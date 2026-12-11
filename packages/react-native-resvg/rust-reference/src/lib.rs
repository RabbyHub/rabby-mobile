//! Reference policy data for the C++ safe-SVG implementation.
//!
//! This crate is deliberately not a dependency of the mobile application. It
//! keeps the security limits and representative rejected inputs reviewable in
//! Rust while the production implementation lives in `cpp/SafeSvg.*`.

#![forbid(unsafe_code)]

pub const MAX_INPUT_BYTES: usize = 5 * 1024 * 1024;
pub const MAX_XML_NODES: usize = 10_000;
pub const MAX_XML_DEPTH: usize = 64;
pub const MAX_ATTRIBUTES: usize = 50_000;
pub const MAX_ATTRIBUTE_VALUE_BYTES: usize = 64 * 1024;
pub const MAX_STYLESHEET_BYTES: usize = 64 * 1024;
pub const MAX_TEXT_CHARACTERS: usize = 16 * 1024;
pub const MAX_EMBEDDED_PNG_BYTES: usize = 4 * 1024 * 1024;
pub const MAX_EMBEDDED_PNG_PIXELS: u64 = 4 * 1024 * 1024;
pub const MAX_TOTAL_EMBEDDED_PNG_PIXELS: u64 = 16 * 1024 * 1024;
pub const MIN_MAX_EDGE: u32 = 16;
pub const MAX_MAX_EDGE: u32 = 4096;
pub const MAX_ALLOWED_PIXELS: u32 = 16 * 1024 * 1024;

pub const FORBIDDEN_ELEMENTS: &[&str] = &[
    "script",
    "foreignObject",
    "animate",
    "animateMotion",
    "animateTransform",
    "set",
    "audio",
    "video",
    "iframe",
];

pub const UNSUPPORTED_ELEMENTS: &[&str] = &["textPath"];

pub const UNSAFE_SNIPPETS: &[&str] = &[
    "<!doctype",
    "<!entity",
    "<?xml-stylesheet",
    "javascript:",
    "file:",
    "data:",
    "http:",
    "https:",
    "expression(",
];
