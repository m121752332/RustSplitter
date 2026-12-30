use std::io::Write;
use std::process::{Command, Stdio};

fn run(args: &[&str], stdin: &str) -> (bool, String, String) {
    let mut child = Command::new(env!("CARGO_BIN_EXE_rustsplitter"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(stdin.as_bytes())
        .unwrap();
    let out = child.wait_with_output().unwrap();
    (
        out.status.success(),
        String::from_utf8(out.stdout).unwrap(),
        String::from_utf8(out.stderr).unwrap(),
    )
}

#[test]
fn builds_sql_from_stdin() {
    let (ok, out, err) = run(&["-c", "oea01", "-n"], "1\r\n2\r\n2\r\nX\r\n");
    assert!(ok);
    assert_eq!(out.trim(), "oea01 IN ('1','2','X')");
    assert!(err.contains("重複 2 × 2"));
}

#[test]
fn empty_column_outputs_parentheses() {
    let (ok, out, _) = run(&["-c", "", "-n"], "1\n2");
    assert!(ok);
    assert_eq!(out.trim(), "(1,2)");
}

#[test]
fn list_mode() {
    let (ok, out, _) = run(&["--list", "-d", "comma"], "b,a,b");
    assert!(ok);
    assert_eq!(out, "b\na\n");
}

#[test]
fn bad_column_fails() {
    let (ok, _, err) = run(&["-c", "x;drop"], "a");
    assert!(!ok);
    assert!(err.contains("不允許的字元"));
}
