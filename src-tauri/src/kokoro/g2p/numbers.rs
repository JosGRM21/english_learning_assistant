//! Digits -> English words expansion for dictionary-based G2P.

const ONES: [&str; 20] = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
    "nineteen",
];
const TENS: [&str; 10] = [
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];
const SCALES: [(u64, &str); 4] = [
    (1_000_000_000_000, "trillion"),
    (1_000_000_000, "billion"),
    (1_000_000, "million"),
    (1_000, "thousand"),
];

fn under_thousand(n: u64, out: &mut Vec<&'static str>) {
    if n >= 100 {
        out.push(ONES[(n / 100) as usize]);
        out.push("hundred");
        let rest = n % 100;
        if rest > 0 {
            under_thousand(rest, out);
        }
        return;
    }
    if n < 20 {
        if n > 0 {
            out.push(ONES[n as usize]);
        }
        return;
    }
    out.push(TENS[(n / 10) as usize]);
    if n % 10 > 0 {
        out.push(ONES[(n % 10) as usize]);
    }
}

fn cardinal_words(n: u64) -> Vec<&'static str> {
    if n == 0 {
        return vec!["zero"];
    }
    let mut out = Vec::new();
    let mut remaining = n;
    for &(scale, name) in &SCALES {
        if remaining >= scale {
            let count = remaining / scale;
            under_thousand(count, &mut out);
            out.push(name);
            remaining %= scale;
        }
    }
    if remaining > 0 {
        under_thousand(remaining, &mut out);
    }
    out
}

fn ordinalize(last: &str) -> String {
    match last {
        "one" => "first".into(),
        "two" => "second".into(),
        "three" => "third".into(),
        "five" => "fifth".into(),
        "eight" => "eighth".into(),
        "nine" => "ninth".into(),
        "twelve" => "twelfth".into(),
        _ if last.ends_with('y') => format!("{}ieth", &last[..last.len() - 1]),
        _ => format!("{last}th"),
    }
}

fn parse_int(s: &str) -> Option<u64> {
    if s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    s.parse().ok()
}

/// Expands a numeric token into space-separated English words (UTF-8 safe).
pub(crate) fn expand(token: &str) -> Option<String> {
    let negative = token.starts_with('-');
    let token = token.trim_start_matches('-');

    let (currency, token) = if let Some(rest) = token.strip_prefix('$') {
        (Some(("dollar", "cent")), rest)
    } else if let Some(rest) = token.strip_prefix('£') {
        (Some(("pound", "pence")), rest)
    } else if let Some(rest) = token.strip_prefix('€') {
        (Some(("euro", "cent")), rest)
    } else {
        (None, token)
    };

    let ordinal_suffix = ["st", "nd", "rd", "th"]
        .iter()
        .find(|suf| token.ends_with(*suf) && token.len() > suf.len());
    let token = match ordinal_suffix {
        Some(suf) => &token[..token.len() - suf.len()],
        None => token,
    };

    let mut words: Vec<String> = Vec::new();
    if negative {
        words.push("minus".to_string());
    }

    let cleaned: String = token.chars().filter(|&c| c != ',').collect();
    let (int_part, frac_part) = match cleaned.split_once('.') {
        Some((i, f)) => (i, Some(f)),
        None => (cleaned.as_str(), None),
    };
    if frac_part.is_some_and(|f| f.contains('.')) {
        return None;
    }

    let int_value = parse_int(int_part)?;
    let mut int_words: Vec<&'static str> = cardinal_words(int_value);
    if let Some(last) = int_words.pop() {
        if ordinal_suffix.is_some() && frac_part.is_none() {
            words.extend(int_words.iter().map(|s| s.to_string()));
            words.push(ordinalize(last));
        } else {
            int_words.push(last);
            words.extend(int_words.iter().map(|s| s.to_string()));
        }
    }

    if let Some((name, _)) = currency {
        words.push(if int_value == 1 {
            name.into()
        } else {
            format!("{name}s")
        });
    }

    if let Some(frac) = frac_part {
        if !frac.is_empty() {
            if let Some((_, cent_name)) = currency {
                let cents = parse_int(frac)?;
                let cents = if frac.len() == 1 { cents * 10 } else { cents };
                words.push("and".into());
                words.extend(cardinal_words(cents).iter().map(|s| s.to_string()));
                words.push(if cents == 1 {
                    cent_name.into()
                } else {
                    format!("{cent_name}s")
                });
            } else {
                words.push("point".into());
                for c in frac.chars() {
                    let d = c.to_digit(10)?;
                    words.push(ONES[d as usize].to_string());
                }
            }
        }
    }

    Some(words.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expands_currency_including_utf8_pounds_and_euros() {
        assert_eq!(
            expand("$5.50").as_deref(),
            Some("five dollars and fifty cents")
        );
        assert_eq!(expand("£10").as_deref(), Some("ten pounds"));
        assert_eq!(expand("€3.25").as_deref(), Some("three euros and twenty five cents"));
    }

    #[test]
    fn expands_cardinals_decimals_and_ordinals() {
        assert_eq!(
            expand("1,234").as_deref(),
            Some("one thousand two hundred thirty four")
        );
        assert_eq!(expand("3.14").as_deref(), Some("three point one four"));
        assert_eq!(expand("22nd").as_deref(), Some("twenty second"));
    }
}
