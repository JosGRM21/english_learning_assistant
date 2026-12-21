//! English (American and British) dictionary-first G2P with gzip-compressed Misaki tables.

use flate2::read::GzDecoder;
use std::collections::HashMap;
use std::io::Read;
use std::sync::OnceLock;

use super::{fallback, numbers, text, EnglishAccent};

const EN_US_TSV_GZ: &[u8] = include_bytes!("../assets/en_us.tsv.gz");
const EN_GB_TSV_GZ: &[u8] = include_bytes!("../assets/en_gb.tsv.gz");
const EN_US_VERB_TSV: &str = include_str!("../assets/en_us_verb.tsv");
const EN_GB_VERB_TSV: &str = include_str!("../assets/en_gb_verb.tsv");

const VERB_CONTEXT: &[&str] = &[
    "to", "will", "would", "can", "could", "shall", "should", "must", "might", "may", "let",
    "let's",
];

fn looks_like_adverb(word: &str) -> bool {
    let lower = word.to_lowercase();
    lower.chars().count() > 2 && lower.ends_with("ly")
}

struct Lexicon {
    words: HashMap<String, String>,
}

fn capitalize(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(first) => {
            first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase()
        }
    }
}

fn decompress_tsv(gz_bytes: &[u8]) -> String {
    let mut decoder = GzDecoder::new(gz_bytes);
    let mut out = String::with_capacity(5 * 1024 * 1024);
    if decoder.read_to_string(&mut out).is_err() {
        return String::new();
    }
    out
}

impl Lexicon {
    fn load_gz(gz_bytes: &[u8]) -> Self {
        let tsv = decompress_tsv(gz_bytes);
        let line_count = tsv.lines().count();
        let mut words = HashMap::with_capacity(line_count * 2);

        let entries: Vec<(&str, &str)> =
            tsv.lines().filter_map(|line| line.split_once('\t')).collect();

        for &(w, p) in &entries {
            if w.chars().count() < 2 {
                continue;
            }
            let lower = w.to_lowercase();
            if w == lower {
                let cap = capitalize(w);
                if cap != w {
                    words.entry(cap).or_insert_with(|| p.to_string());
                }
            } else if w == capitalize(&lower) {
                words.entry(lower).or_insert_with(|| p.to_string());
            }
        }

        for (w, p) in entries {
            words.insert(w.to_string(), p.to_string());
        }

        Lexicon { words }
    }

    fn get(&self, word: &str) -> Option<&str> {
        self.words.get(word).map(String::as_str)
    }

    fn is_known(&self, word: &str) -> bool {
        if self.words.contains_key(word) {
            return true;
        }
        if word.chars().count() == 1 {
            return true;
        }
        let upper = word.to_uppercase();
        if word == upper && self.words.contains_key(&word.to_lowercase()) {
            return true;
        }
        false
    }
}

fn us_lexicon() -> &'static Lexicon {
    static LEX: OnceLock<Lexicon> = OnceLock::new();
    LEX.get_or_init(|| Lexicon::load_gz(EN_US_TSV_GZ))
}

fn gb_lexicon() -> &'static Lexicon {
    static LEX: OnceLock<Lexicon> = OnceLock::new();
    LEX.get_or_init(|| Lexicon::load_gz(EN_GB_TSV_GZ))
}

fn load_verb_table(tsv: &'static str) -> HashMap<&'static str, &'static str> {
    tsv.lines().filter_map(|line| line.split_once('\t')).collect()
}

fn us_verb_table() -> &'static HashMap<&'static str, &'static str> {
    static TABLE: OnceLock<HashMap<&'static str, &'static str>> = OnceLock::new();
    TABLE.get_or_init(|| load_verb_table(EN_US_VERB_TSV))
}

fn gb_verb_table() -> &'static HashMap<&'static str, &'static str> {
    static TABLE: OnceLock<HashMap<&'static str, &'static str>> = OnceLock::new();
    TABLE.get_or_init(|| load_verb_table(EN_GB_VERB_TSV))
}

mod suffix {
    pub(super) fn s(stem: &str, british: bool) -> String {
        match stem.chars().last() {
            Some(c) if "ptkfθ".contains(c) => format!("{stem}s"),
            Some(c) if "szʃʒʧʤ".contains(c) => {
                format!("{stem}{}z", if british { "ɪ" } else { "ᵻ" })
            }
            _ => format!("{stem}z"),
        }
    }

    pub(super) fn ed(stem: &str, british: bool) -> String {
        let mut chars = stem.chars();
        let last = match chars.next_back() {
            Some(c) => c,
            None => return stem.to_string(),
        };
        if "pkfθʃsʧ".contains(last) {
            format!("{stem}t")
        } else if last == 'd' {
            format!("{stem}{}d", if british { "ɪ" } else { "ᵻ" })
        } else if last != 't' {
            format!("{stem}d")
        } else if british || stem.chars().count() < 2 {
            format!("{stem}ɪd")
        } else {
            let second_last = chars.next_back();
            let taus = "AIOWYiuæɑəɛɪɹʊʌ";
            if second_last.is_some_and(|c| taus.contains(c)) {
                let base: String = stem.chars().take(stem.chars().count() - 1).collect();
                format!("{base}ɾᵻd")
            } else {
                format!("{stem}ᵻd")
            }
        }
    }

    pub(super) fn ing(stem: &str, british: bool) -> Option<String> {
        let mut chars: Vec<char> = stem.chars().collect();
        let last = *chars.last()?;
        if british {
            if "əː".contains(last) {
                return None;
            }
        } else if chars.len() > 1 && last == 't' {
            let taus = "AIOWYiuæɑəɛɪɹʊʌ";
            if taus.contains(chars[chars.len() - 2]) {
                chars.pop();
                let base: String = chars.into_iter().collect();
                return Some(format!("{base}ɾɪŋ"));
            }
        }
        Some(format!("{stem}ɪŋ"))
    }
}

fn lookup_by_stemming(lex: &Lexicon, word: &str, british: bool) -> Option<String> {
    let lower = word.to_lowercase();
    let char_count = lower.chars().count();

    if char_count >= 3 {
        if let Some(stem_s) = lower.strip_suffix('s') {
            let stem_opt = if !lower.ends_with("ss") && lex.is_known(stem_s) {
                Some(stem_s.to_string())
            } else if let Some(stem_es) = lower.strip_suffix("'s").or_else(|| {
                if char_count > 4 && !lower.ends_with("ies") {
                    lower.strip_suffix("es")
                } else {
                    None
                }
            }) {
                if lex.is_known(stem_es) {
                    Some(stem_es.to_string())
                } else {
                    None
                }
            } else if char_count > 4 {
                lower.strip_suffix("ies").and_then(|base| {
                    let cand = format!("{base}y");
                    lex.is_known(&cand).then_some(cand)
                })
            } else {
                None
            };

            if let Some(stem) = stem_opt {
                if let Some(ps) = lookup_word(lex, &stem, british) {
                    return Some(suffix::s(&ps, british));
                }
            }
        }
    }

    if char_count >= 4 {
        if let Some(stem_d) = lower.strip_suffix('d') {
            let stem_opt = if !lower.ends_with("dd") && lex.is_known(stem_d) {
                Some(stem_d.to_string())
            } else if char_count > 4 && !lower.ends_with("eed") {
                lower
                    .strip_suffix("ed")
                    .filter(|stem| lex.is_known(stem))
                    .map(str::to_string)
            } else {
                None
            };

            if let Some(stem) = stem_opt {
                if let Some(ps) = lookup_word(lex, &stem, british) {
                    return Some(suffix::ed(&ps, british));
                }
            }
        }
    }

    if char_count >= 5 {
        if let Some(stem_ing) = lower.strip_suffix("ing") {
            let stem_opt = if char_count > 5 && lex.is_known(stem_ing) {
                Some(stem_ing.to_string())
            } else {
                let with_e = format!("{stem_ing}e");
                if lex.is_known(&with_e) {
                    Some(with_e)
                } else if char_count > 5 && doubled_consonant_before_ing(&lower) {
                    let mut stem_chars: Vec<char> = stem_ing.chars().collect();
                    stem_chars.pop();
                    let short_stem: String = stem_chars.into_iter().collect();
                    lex.is_known(&short_stem).then_some(short_stem)
                } else {
                    None
                }
            };

            if let Some(stem) = stem_opt {
                if let Some(ps) = lookup_word(lex, &stem, british) {
                    return suffix::ing(&ps, british);
                }
            }
        }
    }

    None
}

fn doubled_consonant_before_ing(word: &str) -> bool {
    if let Some(rest) = word.strip_suffix("cking") {
        if rest.chars().next_back().is_some() {
            return true;
        }
    }
    let chars: Vec<char> = word.chars().collect();
    let n = chars.len();
    if n < 5 || &chars[n - 3..] != ['i', 'n', 'g'] {
        return false;
    }
    let (a, b) = (chars[n - 5], chars[n - 4]);
    a == b && "bcdgklmnprstvxz".contains(a)
}

fn special_case(word: &str, next_word: Option<&str>) -> Option<&'static str> {
    let next_starts_with_vowel = next_word
        .and_then(|w| w.chars().find(|c| c.is_alphabetic()))
        .is_some_and(|c| "aeiouAEIOU".contains(c));
    match word {
        "a" | "A" => Some("ɐ"),
        "an" | "An" | "AN" => Some("ɐn"),
        "am" | "Am" | "AM" => Some(if next_word.is_some() { "ɐm" } else { "æm" }),
        "the" | "The" | "THE" => Some(if next_starts_with_vowel { "ði" } else { "ðə" }),
        "to" | "To" => Some(if next_word.is_none() {
            "tu"
        } else if next_starts_with_vowel {
            "tʊ"
        } else {
            "tə"
        }),
        "I" => Some("\u{2cc}I"),
        _ => None,
    }
}

fn lookup_word(lex: &Lexicon, word: &str, british: bool) -> Option<String> {
    if let Some(ps) = lex.get(word) {
        return Some(ps.to_string());
    }
    lookup_by_stemming(lex, word, british)
}

fn looks_numeric(token: &str) -> bool {
    let core = token.trim_start_matches(['$', '£', '€', '-']);
    let core = core
        .strip_suffix("st")
        .or_else(|| core.strip_suffix("nd"))
        .or_else(|| core.strip_suffix("rd"))
        .or_else(|| core.strip_suffix("th"))
        .unwrap_or(core);
    !core.is_empty() && core.chars().next().is_some_and(|c| c.is_ascii_digit())
}

fn phonemize_word(
    lex: &Lexicon,
    word: &str,
    prev_prev_word: Option<&str>,
    prev_word: Option<&str>,
    next_word: Option<&str>,
    british: bool,
) -> Option<String> {
    if let Some(ps) = special_case(word, next_word) {
        return Some(ps.to_string());
    }
    if looks_numeric(word) {
        let expanded = numbers::expand(word)?;
        let mut out = Vec::new();
        let words: Vec<&str> = expanded.split_whitespace().collect();
        for (i, w) in words.iter().enumerate() {
            let next = words.get(i + 1).copied().or(next_word);
            out.push(phonemize_word(lex, w, None, None, next, british)?);
        }
        return Some(out.join(" "));
    }

    let verb_context_active = prev_word
        .is_some_and(|p| VERB_CONTEXT.contains(&p.to_lowercase().as_str()))
        || (prev_word.is_some_and(looks_like_adverb)
            && prev_prev_word
                .is_some_and(|p| VERB_CONTEXT.contains(&p.to_lowercase().as_str())));

    if verb_context_active {
        let verb_table = if british {
            gb_verb_table()
        } else {
            us_verb_table()
        };
        if let Some(&ps) = verb_table.get(word.to_lowercase().as_str()) {
            return Some(ps.to_string());
        }
    }

    if let Some(ps) = lookup_word(lex, word, british) {
        return Some(ps);
    }
    Some(fallback::approximate(word))
}

/// Pre-warms the requested English lexicon dictionary in memory.
pub(crate) fn warmup_lexicon(accent: EnglishAccent) {
    if accent.is_british() {
        let _ = gb_lexicon();
    } else {
        let _ = us_lexicon();
    }
}

pub(crate) fn phonemize(text_in: &str, accent: EnglishAccent) -> Result<String, String> {
    let british = accent.is_british();
    let lex = if british { gb_lexicon() } else { us_lexicon() };
    text::phonemize_clauses(text_in, |run| {
        let words: Vec<&str> = run.split_whitespace().collect();
        let mut out = Vec::with_capacity(words.len());
        for (i, &w) in words.iter().enumerate() {
            let prev_prev = i.checked_sub(2).and_then(|j| words.get(j)).copied();
            let prev = i.checked_sub(1).and_then(|j| words.get(j)).copied();
            let next = words.get(i + 1).copied();
            let ps = phonemize_word(lex, w, prev_prev, prev, next, british).unwrap_or_default();
            if !ps.is_empty() {
                out.push(ps);
            }
        }
        Ok(out.join(" "))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loads_compressed_us_and_gb_dictionaries() {
        assert_eq!(us_lexicon().get("cat"), Some("kˈæt"));
        assert!(gb_lexicon().get("colour").is_some() || gb_lexicon().get("water").is_some());
    }

    #[test]
    fn resolves_verb_context_homographs_and_numbers() {
        let noun = phonemize("the record", EnglishAccent::Us).unwrap();
        let verb = phonemize("to record", EnglishAccent::Us).unwrap();
        assert_ne!(noun, verb);

        let nums = phonemize("I have 24 cats.", EnglishAccent::Us).unwrap();
        assert!(nums.contains(us_lexicon().get("twenty").unwrap()));
        assert!(nums.contains(us_lexicon().get("four").unwrap()));
    }

    #[test]
    fn stems_non_ascii_or_apostrophe_safely_without_panicking() {
        let ps = phonemize("cafés naïve's Zzyzxville", EnglishAccent::Us).unwrap();
        assert!(!ps.is_empty());
    }
}
