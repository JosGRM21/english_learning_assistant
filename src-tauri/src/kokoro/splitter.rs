//! Linguistic sentence/clause splitter and phoneme-budget chunker (100% UTF-8 safe).

use super::g2p::{self, EnglishAccent};
use super::vocab;

const ABBREVIATIONS: &[&str] = &[
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "sgt", "col", "gen", "rep", "sen", "gov", "lt",
    "maj", "capt", "st", "mt", "etc", "co", "inc", "ltd", "dept", "vs", "p", "pg", "fig", "no",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec", "sun",
    "mon", "tu", "tue", "tues", "wed", "th", "thu", "thur", "thurs", "fri", "sat", "e.g", "i.e",
    "u.s", "u.s.a", "u.k", "a.m", "p.m",
];

/// Ensures every clause/word ends with terminal punctuation so Kokoro's duration
/// predictor emits natural cadence instead of stretching isolated words.
pub fn ensure_terminal_punctuation(text: &str) -> String {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let last_char = trimmed.chars().last().unwrap();
    if matches!(last_char, '.' | '?' | '!' | ';' | ':' | ',' | '…') {
        trimmed.to_string()
    } else {
        format!("{trimmed}.")
    }
}

fn is_abbreviation_before_period(text: &str, period_byte_idx: usize) -> bool {
    let before = &text[..period_byte_idx];
    let token_start = before
        .rfind(char::is_whitespace)
        .map(|i| i + before[i..].chars().next().map_or(1, char::len_utf8))
        .unwrap_or(0);
    let token = before[token_start..]
        .trim_start_matches(['"', '\'', '(', '[', '\u{201c}', '\u{2018}'])
        .to_lowercase();
    if token.is_empty() {
        return false;
    }
    if ABBREVIATIONS.contains(&token.as_str()) {
        return true;
    }
    // Single-letter initials (e.g. "J." or "U.S.")
    if token.chars().count() == 1 && token.chars().all(|c| c.is_ascii_alphabetic()) {
        return true;
    }
    // Dotted acronyms like "u.s" or "a.m"
    if token.contains('.') && token.chars().all(|c| c.is_ascii_alphabetic() || c == '.') {
        return true;
    }
    false
}

/// Splits input text into natural sentence boundaries while preserving abbreviations,
/// decimals, ellipsis, and balanced quotes/parentheses.
pub fn split_into_sentence_chunks(text: &str) -> Vec<String> {
    let trimmed_all = text.trim();
    if trimmed_all.is_empty() {
        return Vec::new();
    }

    let mut chunks = Vec::new();
    let mut start_byte = 0usize;
    let mut paren_depth = 0usize;
    let mut in_double_quotes = false;

    let chars: Vec<(usize, char)> = trimmed_all.char_indices().collect();
    let len = chars.len();

    for idx in 0..len {
        let (byte_idx, ch) = chars[idx];
        match ch {
            '(' | '[' => paren_depth += 1,
            ')' | ']' => paren_depth = paren_depth.saturating_sub(1),
            '"' => in_double_quotes = !in_double_quotes,
            '\u{201c}' => in_double_quotes = true,
            '\u{201d}' => in_double_quotes = false,
            '\n' => {
                let slice = trimmed_all[start_byte..byte_idx].trim();
                if !slice.is_empty() {
                    chunks.push(ensure_terminal_punctuation(slice));
                }
                start_byte = byte_idx + ch.len_utf8();
                paren_depth = 0;
                in_double_quotes = false;
            }
            '.' | '?' | '!' | ';' if paren_depth == 0 && !in_double_quotes => {
                if ch == '.' {
                    // Decimal number: digit.digit
                    let prev_digit = idx > 0 && chars[idx - 1].1.is_ascii_digit();
                    let next_digit = idx + 1 < len && chars[idx + 1].1.is_ascii_digit();
                    if prev_digit && next_digit {
                        continue;
                    }
                    // Ellipsis: "..."
                    let prev_dot = idx > 0 && chars[idx - 1].1 == '.';
                    let next_dot = idx + 1 < len && chars[idx + 1].1 == '.';
                    if prev_dot || next_dot {
                        continue;
                    }
                    // Known abbreviation or initial
                    if is_abbreviation_before_period(trimmed_all, byte_idx) {
                        continue;
                    }
                    // Domain / lowercase continuation immediately after period without space
                    if let Some((_, next_ch)) = chars.get(idx + 1) {
                        if !next_ch.is_whitespace() && !matches!(next_ch, '"' | ')' | ']' | '\u{201d}') {
                            continue;
                        }
                    }
                }

                // Consume trailing closing quotes/brackets or repeated !/?
                let mut end_idx = idx;
                while end_idx + 1 < len {
                    let (_, next_c) = chars[end_idx + 1];
                    if matches!(next_c, '.' | '?' | '!' | '"' | ')' | ']' | '\u{201d}' | '\'') {
                        end_idx += 1;
                    } else {
                        break;
                    }
                }
                let (end_byte, end_ch) = chars[end_idx];
                let slice_end = end_byte + end_ch.len_utf8();
                let slice = trimmed_all[start_byte..slice_end].trim();
                if !slice.is_empty() {
                    chunks.push(ensure_terminal_punctuation(slice));
                }
                start_byte = slice_end;
            }
            _ => {}
        }
    }

    if start_byte < trimmed_all.len() {
        let remainder = trimmed_all[start_byte..].trim();
        if !remainder.is_empty() {
            chunks.push(ensure_terminal_punctuation(remainder));
        }
    }

    if chunks.is_empty() {
        chunks.push(ensure_terminal_punctuation(trimmed_all));
    }

    chunks
}

/// Fast-tracks the first sentence if it exceeds 10 words by splitting on the first
/// clause boundary (comma, semicolon, colon, em-dash), using UTF-8-safe byte offsets.
pub fn split_into_fast_ttfa_chunks(text: &str) -> Vec<String> {
    let base_sentences = split_into_sentence_chunks(text);
    let mut optimized = Vec::with_capacity(base_sentences.len() + 1);

    for (i, sentence) in base_sentences.into_iter().enumerate() {
        if i == 0 && sentence.split_whitespace().count() > 10 {
            if let Some(byte_idx) = sentence.find([',', ';', ':', '—']) {
                if let Some(delim) = sentence[byte_idx..].chars().next() {
                    let split_pos = byte_idx + delim.len_utf8();
                    let (first, rest) = sentence.split_at(split_pos);
                    if first.split_whitespace().count() >= 3
                        && rest.split_whitespace().count() >= 3
                    {
                        optimized.push(ensure_terminal_punctuation(first.trim()));
                        optimized.push(ensure_terminal_punctuation(rest.trim()));
                        continue;
                    }
                }
            }
        }
        optimized.push(sentence);
    }
    optimized
}

/// Ensures every segment fits within Kokoro's 510-phoneme context window by recursively
/// splitting oversized segments on clauses or words before inference.
pub fn prepare_phoneme_segments(
    text: &str,
    accent: EnglishAccent,
) -> Result<Vec<(String, usize)>, String> {
    let raw_segments = split_into_fast_ttfa_chunks(text);
    let mut out = Vec::new();
    for seg in raw_segments {
        push_within_budget(&seg, accent, 0, &mut out)?;
    }
    Ok(out)
}

fn push_within_budget(
    segment: &str,
    accent: EnglishAccent,
    depth: usize,
    out: &mut Vec<(String, usize)>,
) -> Result<(), String> {
    let phonemes = g2p::phonemize(segment, accent)?;
    let count = vocab::phoneme_count(&phonemes);
    if count == 0 {
        return Ok(());
    }
    if count <= vocab::MAX_PHONEMES {
        out.push((phonemes, count));
        return Ok(());
    }

    // Try splitting by clause punctuation first, then by whitespace halves
    if depth == 0 {
        let clauses: Vec<String> = split_by_delimiters(segment, &[',', ';', ':', '—']);
        if clauses.len() > 1 {
            for c in clauses {
                push_within_budget(&ensure_terminal_punctuation(&c), accent, 1, out)?;
            }
            return Ok(());
        }
    }

    let words: Vec<&str> = segment.split_whitespace().collect();
    if words.len() > 1 && depth < 6 {
        let mid = words.len() / 2;
        let left = ensure_terminal_punctuation(&words[..mid].join(" "));
        let right = ensure_terminal_punctuation(&words[mid..].join(" "));
        push_within_budget(&left, accent, depth + 1, out)?;
        push_within_budget(&right, accent, depth + 1, out)?;
        return Ok(());
    }

    // Ultimate fallback: truncate phonemes safely to MAX_PHONEMES
    let truncated: String = phonemes.chars().take(vocab::MAX_PHONEMES).collect();
    let truncated_count = vocab::phoneme_count(&truncated);
    if truncated_count > 0 {
        out.push((truncated, truncated_count));
    }
    Ok(())
}

fn split_by_delimiters(text: &str, delims: &[char]) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = String::new();
    for ch in text.chars() {
        cur.push(ch);
        if delims.contains(&ch) && !cur.trim().is_empty() {
            out.push(cur.trim().to_string());
            cur.clear();
        }
    }
    if !cur.trim().is_empty() {
        out.push(cur.trim().to_string());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_abbreviations_decimals_and_ellipsis() {
        let text = "Dr. Smith went to the U.S. at 3.14 p.m. Wait... What happened? Mr. Jones knows e.g. this.";
        let chunks = split_into_sentence_chunks(text);
        assert_eq!(chunks.len(), 2, "chunks were: {chunks:?}");
        assert!(chunks[0].contains("Dr. Smith"));
        assert!(chunks[0].contains("3.14"));
        assert!(chunks[0].contains("Wait... What happened?"));
        assert!(chunks[1].contains("Mr. Jones"));

        let three = split_into_sentence_chunks("Hello world! How are you? Fine, thanks.");
        assert_eq!(three.len(), 3);
    }

    #[test]
    fn fast_ttfa_handles_multibyte_em_dash_without_panicking() {
        let long_em_dash = "Although the international conference was postponed for several weeks — the dedicated research team continued refining their final presentation.";
        let chunks = split_into_fast_ttfa_chunks(long_em_dash);
        assert!(chunks.len() >= 2, "expected split on em-dash: {chunks:?}");
        assert!(chunks[0].ends_with('—') || chunks[0].ends_with('.'));
    }

    #[test]
    fn enforces_max_phoneme_budget_on_huge_text() {
        let huge = "International cooperation between universities fosters resilient innovation, ".repeat(40);
        let segs = prepare_phoneme_segments(&huge, EnglishAccent::Us).unwrap();
        assert!(segs.len() > 1);
        for (_, count) in &segs {
            assert!(*count <= vocab::MAX_PHONEMES);
        }
    }
}
