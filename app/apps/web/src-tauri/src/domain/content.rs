//! 载荷内容判型纯函数：以内容本身识别 JSON / HTML（响应头与 URL 形态仅作
//! 辅助——服务器返回不规范 Content-Type 时判型不退化）。

/// JSON 载荷：首个非空白字符为 `{` 或 `[`（RFC 8259 的两根值形态）。
pub fn is_json_payload(text: &str) -> bool {
    matches!(
        text.trim_start().as_bytes().first(),
        Some(b'{') | Some(b'[')
    )
}

/// HTML 载荷：前导空白后以 `<!doctype html` 或 `<html` 开头（ASCII 大小写
/// 不敏感；只比对开头一小段，不做整串扫描）。
pub fn is_html_payload(text: &str) -> bool {
    let head = text.trim_start();
    let bytes = head.as_bytes();
    bytes.len() >= 5 && bytes[..5].eq_ignore_ascii_case(b"<html")
        || (bytes.len() >= 14 && bytes[..14].eq_ignore_ascii_case(b"<!doctype html"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_payload_recognized_by_first_non_ws_char() {
        assert!(is_json_payload(r#"{"openapi":"3.0.0"}"#));
        assert!(is_json_payload("  \r\n\t [1,2]"));
        assert!(!is_json_payload("<!DOCTYPE html><html></html>"));
        assert!(!is_json_payload("window.ui = SwaggerUIBundle()"));
        assert!(!is_json_payload(""));
        assert!(!is_json_payload("   "));
    }

    #[test]
    fn html_payload_recognized_by_prefix_case_insensitive() {
        assert!(is_html_payload("<!DOCTYPE html><html><body></body></html>"));
        assert!(is_html_payload("<!doctype html>"));
        assert!(is_html_payload("<HTML><BODY>legacy</BODY></HTML>"));
        assert!(is_html_payload("  \n <html lang=\"zh-CN\">"));
        assert!(!is_html_payload(r#"{"openapi":"3.0.0"}"#));
        assert!(!is_html_payload("<div>not a document root</div>"));
        assert!(!is_html_payload("<h"));
    }
}
