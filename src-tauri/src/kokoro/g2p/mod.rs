//! English-only Grapheme-to-Phoneme (G2P) frontend for Kokoro TTS (US & UK).

pub mod en;
pub mod fallback;
pub mod numbers;
pub mod text;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnglishAccent {
    Us,
    Gb,
}

impl EnglishAccent {
    pub fn from_voice(voice: &str) -> Self {
        if voice.starts_with("bf_") || voice.starts_with("bm_") {
            Self::Gb
        } else {
            Self::Us
        }
    }

    pub fn is_british(self) -> bool {
        matches!(self, Self::Gb)
    }
}

/// Converts English text into Kokoro-compatible IPA phoneme strings.
pub fn phonemize(text_in: &str, accent: EnglishAccent) -> Result<String, String> {
    en::phonemize(text_in, accent)
}
