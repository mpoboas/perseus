//! The login keychain through Apple's own `security` tool, the way GitHub's CLI does it.
//!
//! macOS ties a keychain item to the program that made it, by code signature. A build without a
//! Developer ID is a new program at every version, so each update would bring the password prompts
//! back. `/usr/bin/security` always has the same signature, so nobody is asked. The price, accepted
//! by the project's owner and written down in `docs/threat-model.md`: any program running as this
//! user can read the item the same way.
//!
//! The secret never appears in a process's arguments, which other users can list: writes go to
//! `security -i` through its standard input, and reads come back on standard output.

use std::io::Write;
use std::process::{Command, Output, Stdio};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;

const SECURITY: &str = "/usr/bin/security";
/// What `security` exits with when there is no such item (`errSecItemNotFound`).
const NOT_FOUND: i32 = 44;
/// `security -i` reads lines into a 4096-byte buffer and would cut a longer one short.
const MAX_LINE: usize = 4000;

#[derive(Debug)]
pub enum Failure {
    /// Longer than `security -i` can take in one line.
    TooLong,
    Tool(String),
}

fn failure(out: &Output) -> Failure {
    let text = String::from_utf8_lossy(&out.stderr);
    let text = text.trim();
    Failure::Tool(if text.is_empty() {
        format!("security: {}", out.status)
    } else {
        text.to_string()
    })
}

fn run(args: &[&str]) -> Result<Output, Failure> {
    Command::new(SECURITY)
        .args(args)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| Failure::Tool(e.to_string()))
}

pub fn get(service: &str, account: &str) -> Result<Option<String>, Failure> {
    let out = run(&["find-generic-password", "-s", service, "-a", account, "-w"])?;
    if out.status.code() == Some(NOT_FOUND) {
        return Ok(None);
    }
    if !out.status.success() {
        return Err(failure(&out));
    }
    let text = String::from_utf8_lossy(&out.stdout);
    BASE64
        .decode(text.trim())
        .ok()
        .and_then(|b| String::from_utf8(b).ok())
        .map(Some)
        .ok_or_else(|| Failure::Tool("stored credential is corrupt".into()))
}

/// The line `security -i` is given. The names come from validated ids and hosts and the value is
/// base64, so nothing in it can end a quote; anything else is refused rather than escaped.
fn add_command(service: &str, account: &str, secret: &str) -> Result<String, Failure> {
    let plain = |s: &str| {
        !s.is_empty()
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"@.:-_[]".contains(&b))
    };
    if !plain(service) || !plain(account) {
        return Err(Failure::Tool("unexpected character in the name".into()));
    }
    let line = format!(
        "add-generic-password -U -s \"{service}\" -a \"{account}\" -w \"{}\"\n",
        BASE64.encode(secret)
    );
    if line.len() > MAX_LINE {
        return Err(Failure::TooLong);
    }
    Ok(line)
}

pub fn set(service: &str, account: &str, secret: &str) -> Result<(), Failure> {
    let line = add_command(service, account, secret)?;
    let mut child = Command::new(SECURITY)
        .arg("-i")
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| Failure::Tool(e.to_string()))?;
    child
        .stdin
        .take()
        .expect("stdin was piped")
        .write_all(line.as_bytes())
        .map_err(|e| Failure::Tool(e.to_string()))?;
    let out = child
        .wait_with_output()
        .map_err(|e| Failure::Tool(e.to_string()))?;
    // Interactive mode can report success for a command that failed, so look.
    match get(service, account)? {
        Some(stored) if stored == secret => Ok(()),
        _ => Err(failure(&out)),
    }
}

pub fn delete(service: &str, account: &str) -> Result<(), Failure> {
    let out = run(&["delete-generic-password", "-s", service, "-a", account])?;
    if out.status.success() || out.status.code() == Some(NOT_FOUND) {
        Ok(())
    } else {
        Err(failure(&out))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_command_quotes_nothing_it_has_to_escape() {
        let line = add_command("perseus-git", "abc@github.com:8443", "{\"t\":\"x y\"}\n").unwrap();
        assert_eq!(line.matches('\n').count(), 1);
        assert_eq!(line.matches('"').count(), 6);
        assert!(!line.contains("x y"));
        for bad in ["a\"b", "a b", "a\nb", "a\\b", "", "$(id)"] {
            assert!(add_command("perseus-git", bad, "s").is_err(), "{bad:?}");
        }
    }

    #[test]
    fn a_secret_that_would_be_cut_short_is_refused() {
        assert!(matches!(
            add_command("s", "a", &"x".repeat(4000)),
            Err(Failure::TooLong)
        ));
    }
}
