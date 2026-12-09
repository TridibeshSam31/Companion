use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::io::{self, Read, Write};

pub const MAX_NATIVE_MESSAGE_BYTES: usize = 32_768;

#[derive(Debug, Clone, Deserialize)]
pub struct PipeAuthConfig {
    #[serde(rename = "pipeName")]
    pub pipe_name: String,
    #[serde(rename = "authToken")]
    pub auth_token: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct HostStatusMessage {
    #[serde(rename = "type")]
    pub msg_type: &'static str,
    pub connected: bool,
    pub reason: String,
}

pub fn read_native_message<R: Read>(reader: &mut R) -> io::Result<Option<String>> {
    let mut len_buf = [0u8; 4];
    match reader.read_exact(&mut len_buf) {
        Ok(()) => {}
        Err(err) if err.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(err) => return Err(err),
    }

    let msg_len = u32::from_le_bytes(len_buf) as usize;
    if msg_len == 0 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Empty native message frame",
        ));
    }
    if msg_len > MAX_NATIVE_MESSAGE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("Native message exceeds max size ({msg_len} > {MAX_NATIVE_MESSAGE_BYTES})"),
        ));
    }

    let mut body = vec![0u8; msg_len];
    reader.read_exact(&mut body)?;
    String::from_utf8(body)
        .map(Some)
        .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, format!("Invalid UTF-8: {err}")))
}

pub fn write_native_message<W: Write>(writer: &mut W, json_text: &str) -> io::Result<()> {
    let bytes = json_text.as_bytes();
    if bytes.len() > MAX_NATIVE_MESSAGE_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "Outbound native message exceeds max size",
        ));
    }
    let len_bytes = (bytes.len() as u32).to_le_bytes();
    writer.write_all(&len_bytes)?;
    writer.write_all(bytes)?;
    writer.flush()
}

pub fn validate_inbound_chrome_json(raw: &str) -> Result<Value, String> {
    let val: Value =
        serde_json::from_str(raw).map_err(|err| format!("Malformed JSON from browser: {err}"))?;
    let obj = val
        .as_object()
        .ok_or_else(|| "Browser message must be a JSON object".to_string())?;
    let version = obj.get("protocol_version").and_then(|v| v.as_u64());
    if version != Some(1) {
        return Err("Unsupported or missing protocol_version".to_string());
    }
    if !obj.contains_key("type") && !obj.contains_key("command") {
        return Err("Missing message type or command".to_string());
    }
    Ok(val)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn frames_and_parses_length_prefixed_native_messages() {
        let payload = r#"{"protocol_version":1,"command":"open_dashboard"}"#;
        let mut wire = Vec::new();
        write_native_message(&mut wire, payload).expect("write should succeed");
        assert_eq!(u32::from_le_bytes([wire[0], wire[1], wire[2], wire[3]]) as usize, payload.len());

        let mut cursor = Cursor::new(wire);
        let read_back = read_native_message(&mut cursor)
            .expect("read should succeed")
            .expect("frame should exist");
        assert_eq!(read_back, payload);
        assert!(read_native_message(&mut cursor).expect("eof ok").is_none());
    }

    #[test]
    fn rejects_oversized_or_invalid_messages() {
        let oversized = ((MAX_NATIVE_MESSAGE_BYTES + 1) as u32).to_le_bytes();
        let mut cursor = Cursor::new(oversized.to_vec());
        assert!(read_native_message(&mut cursor).is_err());

        assert!(validate_inbound_chrome_json(r#"{"protocol_version":2,"type":"x"}"#).is_err());
        assert!(validate_inbound_chrome_json("not-json").is_err());
        assert!(validate_inbound_chrome_json(r#"{"protocol_version":1,"command":"pause"}"#).is_ok());
    }
}
