/// 窗口和迁移错误用的中文文案，与命令行的默认语言一致。
pub fn fill(template: &str, values: &[(&str, &str)]) -> String {
    let mut text = template.to_string();
    for (key, value) in values {
        text = text.replace(&format!("{{{key}}}"), value);
    }
    text
}

pub fn format_bytes(bytes: u64) -> String {
    let units = ["B", "KB", "MB", "GB", "TB"];
    let mut value = bytes as f64;
    let mut unit = 0;
    while value >= 1024.0 && unit < units.len() - 1 {
        value /= 1024.0;
        unit += 1;
    }
    if unit == 0 {
        return format!("{value:.0} B");
    }
    let rounded = format!("{value:.1}");
    let text = rounded.strip_suffix(".0").unwrap_or(&rounded);
    format!("{text} {}", units[unit])
}

pub fn has_enough(free_bytes: u64, source_bytes: u64) -> bool {
    if source_bytes == 0 {
        return true;
    }
    free_bytes.saturating_mul(10) > source_bytes.saturating_mul(11)
}

#[cfg(test)]
mod tests {
    use super::{format_bytes, has_enough};

    #[test]
    fn formats_sizes_like_the_cli() {
        assert_eq!(format_bytes(0), "0 B");
        assert_eq!(format_bytes(1024), "1 KB");
        assert_eq!(format_bytes(1536), "1.5 KB");
        assert_eq!(format_bytes(10 * 1024 * 1024 * 1024), "10 GB");
    }

    #[test]
    fn requires_ten_percent_headroom() {
        assert!(has_enough(12, 10));
        assert!(!has_enough(11, 10));
        assert!(has_enough(111, 100));
        assert!(!has_enough(110, 100));
        assert!(has_enough(0, 0));
    }
}
