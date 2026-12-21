// CPU feature detection and runtime microarchitecture dispatch.
// Inspects x86_64 SIMD extensions and physical core topology for optimal ONNX Runtime inference.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct CpuCapabilities {
    pub has_avx512_vnni: bool,
    pub has_avx512_f: bool,
    pub has_avx2: bool,
    pub has_fma: bool,
    pub has_avx: bool,
    pub has_sse42: bool,
    pub physical_cores: usize,
    pub logical_cores: usize,
    pub recommended_threads: usize,
    pub allow_spinning: bool,
    pub preferred_model_precision: &'static str,
    pub tier: &'static str,
}

impl CpuCapabilities {
    /// Detects CPU instruction set extensions and physical core count at runtime.
    pub fn detect() -> Self {
        let physical_cores = num_cpus::get_physical().max(1);
        let logical_cores = num_cpus::get().max(physical_cores);

        #[cfg(target_arch = "x86_64")]
        {
            let has_avx512_vnni = is_x86_feature_detected!("avx512vnni");
            let has_avx512_f = is_x86_feature_detected!("avx512f");
            let has_avx2 = is_x86_feature_detected!("avx2");
            let has_fma = is_x86_feature_detected!("fma");
            let has_avx = is_x86_feature_detected!("avx");
            let has_sse42 = is_x86_feature_detected!("sse4.2");

            // Microarchitecture dispatch based on verified hardware capabilities & benchmarks:
            // - AVX-512 VNNI / AVX2+FMA: 256/512-bit integer SIMD -> INT8 Q8 (2..6 physical cores)
            // - AVX1 (no AVX2/FMA): 256-bit FP32 registers, no 256-bit INT8 -> FP32 is 2.5x-3x faster,
            //   spinning disabled to avoid WebView2 contention and heat on older 2-4 core CPUs
            // - SSE4.2 / Baseline: FP32 with spinning disabled
            let (tier, recommended_threads, allow_spinning, preferred_model_precision) =
                if has_avx512_vnni && has_avx512_f {
                    (
                        "avx512-vnni",
                        physical_cores.clamp(2, 6),
                        physical_cores >= 4,
                        "int8-q8",
                    )
                } else if has_avx2 && has_fma {
                    (
                        "avx2-fma",
                        physical_cores.clamp(2, 6),
                        physical_cores >= 4,
                        "int8-q8",
                    )
                } else if has_avx {
                    ("avx", physical_cores.clamp(1, 4), false, "fp32")
                } else if has_sse42 {
                    ("sse42", physical_cores.clamp(1, 4), false, "fp32")
                } else {
                    ("baseline", physical_cores.clamp(1, 2), false, "fp32")
                };

            Self {
                has_avx512_vnni,
                has_avx512_f,
                has_avx2,
                has_fma,
                has_avx,
                has_sse42,
                physical_cores,
                logical_cores,
                recommended_threads,
                allow_spinning,
                preferred_model_precision,
                tier,
            }
        }
        #[cfg(not(target_arch = "x86_64"))]
        {
            Self {
                has_avx512_vnni: false,
                has_avx512_f: false,
                has_avx2: false,
                has_fma: false,
                has_avx: false,
                has_sse42: false,
                physical_cores,
                logical_cores,
                recommended_threads: physical_cores.clamp(1, 4),
                allow_spinning: false,
                preferred_model_precision: "fp32",
                tier: "generic",
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_valid_core_topology_and_tier() {
        let caps = CpuCapabilities::detect();
        assert!(caps.physical_cores >= 1);
        assert!(caps.logical_cores >= caps.physical_cores);
        assert!(caps.recommended_threads >= 1);
        assert!(caps.recommended_threads <= 6);
        assert!(!caps.tier.is_empty());
        if caps.tier == "avx" || caps.tier == "sse42" || caps.tier == "baseline" {
            assert!(!caps.allow_spinning);
            assert_eq!(caps.preferred_model_precision, "fp32");
        }
        if caps.tier == "avx2-fma" || caps.tier == "avx512-vnni" {
            assert_eq!(caps.preferred_model_precision, "int8-q8");
        }
    }
}
