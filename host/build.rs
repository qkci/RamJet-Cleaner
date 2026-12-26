//! Build script: embeds the RAMJet icon and the requireAdministrator UAC
//! manifest into the Windows executable via MinGW windres.

use std::env;
use std::path::PathBuf;
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=assets/ramjet.rc");
    println!("cargo:rerun-if-changed=assets/ramjet.manifest");
    println!("cargo:rerun-if-changed=assets/ramjet_icon.ico");
    println!("cargo:rerun-if-changed=build.rs");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os != "windows" {
        return;
    }

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").expect("CARGO_MANIFEST_DIR"));
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
    let out_obj = out_dir.join("ramjet_res.o");

    let windres = env::var("WINDRES").unwrap_or_else(|_| "x86_64-w64-mingw32-windres".to_string());
    let status = Command::new(&windres)
        .current_dir(&manifest_dir)
        .arg("assets/ramjet.rc")
        .arg("-O")
        .arg("coff")
        .arg("-o")
        .arg(&out_obj)
        .status()
        .unwrap_or_else(|e| panic!("failed to run {windres}: {e}"));
    assert!(status.success(), "{windres} failed to compile assets/ramjet.rc");

    println!("cargo:rustc-link-arg={}", out_obj.display());
}
