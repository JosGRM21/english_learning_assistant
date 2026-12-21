//! Native lightweight English-only Kokoro v1.0 INT8 TTS engine built directly on `ort`.

pub mod dsp;
pub mod g2p;
pub mod model_manager;
pub mod session;
pub mod splitter;
pub mod vocab;

pub use session::{KokoroNativeEngine, SAMPLE_RATE};
