//! Punctuation-preserving clause splitting for English G2P.

pub(crate) fn is_inside_number(chars: &[char], i: usize) -> bool {
    matches!(chars.get(i), Some('.') | Some(','))
        && i > 0
        && chars[i - 1].is_ascii_digit()
        && chars.get(i + 1).is_some_and(char::is_ascii_digit)
}

pub(crate) fn punctuation_token(c: char) -> Option<char> {
    Some(match c {
        ';' => ';',
        ':' => ':',
        ',' => ',',
        '.' => '.',
        '!' => '!',
        '?' => '?',
        '—' | '–' => '—',
        '…' => '…',
        '"' => '"',
        '(' | '[' | '{' => '(',
        ')' | ']' | '}' => ')',
        '\u{201c}' | '«' => '\u{201c}',
        '\u{201d}' | '»' => '\u{201d}',
        _ => return None,
    })
}

pub(crate) fn phonemize_clauses(
    text: &str,
    mut word_phonemizer: impl FnMut(&str) -> Result<String, String>,
) -> Result<String, String> {
    let mut out = String::new();
    let mut run = String::new();

    let mut flush = |run: &mut String, out: &mut String| -> Result<(), String> {
        if run.trim().is_empty() {
            run.clear();
            return Ok(());
        }
        let ps = word_phonemizer(run.trim())?;
        let ps = ps.trim();
        if !ps.is_empty() {
            let opens = matches!(out.chars().last(), Some('(') | Some('\u{201c}'));
            if !out.is_empty() && !out.ends_with(' ') && !opens {
                out.push(' ');
            }
            out.push_str(ps);
        }
        run.clear();
        Ok(())
    };

    let chars: Vec<char> = text.chars().collect();
    for (i, &c) in chars.iter().enumerate() {
        match punctuation_token(c) {
            Some(_) if is_inside_number(&chars, i) => run.push(c),
            Some(p) => {
                flush(&mut run, &mut out)?;
                if matches!(p, '(' | '\u{201c}') && !out.is_empty() && !out.ends_with(' ') {
                    out.push(' ');
                }
                out.push(p);
            }
            None => run.push(c),
        }
    }
    flush(&mut run, &mut out)?;
    Ok(out.trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn number_separators_are_not_clause_breaks() {
        let chars: Vec<char> = "1,234.5 and, then.".chars().collect();
        assert!(is_inside_number(&chars, 1));
        assert!(is_inside_number(&chars, 5));
        assert!(!is_inside_number(&chars, 11));
        assert!(!is_inside_number(&chars, 17));
    }

    #[test]
    fn punctuation_is_reinserted_between_phonemized_runs() {
        let ps = phonemize_clauses("hi, there.", |run| Ok(run.to_uppercase())).unwrap();
        assert_eq!(ps, "HI, THERE.");
    }
}
