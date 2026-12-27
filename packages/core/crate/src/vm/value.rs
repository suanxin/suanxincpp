use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pointer {
    pub block_id: u32,
    pub offset: i32,
    pub char_offset: Option<i32>,
    pub dim_index: usize,
}

impl Pointer {
    pub fn new(block_id: u32, offset: i32) -> Self {
        Self {
            block_id,
            offset,
            char_offset: None,
            dim_index: 0,
        }
    }

    pub fn with_dim(block_id: u32, offset: i32, dim_index: usize) -> Self {
        Self {
            block_id,
            offset,
            char_offset: None,
            dim_index,
        }
    }

    pub fn with_char(block_id: u32, offset: i32, char_offset: i32) -> Self {
        Self {
            block_id,
            offset,
            char_offset: Some(char_offset),
            dim_index: 0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum StreamManipulator {
    Fixed,
    Scientific,
    DefaultFloat,
    Hex,
    Dec,
    Oct,
    BoolAlpha,
    NoBoolAlpha,
    Left,
    Right,
    Uppercase,
    NoUppercase,
    Flush,
    Ends,
    Ws,
    SetPrecision(usize),
    SetW(usize),
    SetFill(char),
    SetBase(u32),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Value {
    Int(i32),
    UInt(u32),
    LongLong(i64),
    ULongLong(u64),
    Float(f32),
    Double(f64),
    Char(char),
    Bool(bool),
    String(String),
    Pointer(Pointer),
    Array(Vec<Value>),
    Void,
    Manipulator(StreamManipulator),
}

impl Value {
    pub fn is_truthy(&self) -> bool {
        match self {
            Value::Bool(b) => *b,
            Value::Int(i) => *i != 0,
            Value::UInt(u) => *u != 0,
            Value::LongLong(l) => *l != 0,
            Value::ULongLong(ul) => *ul != 0,
            Value::Float(f) => *f != 0.0,
            Value::Double(d) => *d != 0.0,
            Value::Char(c) => *c != '\0',
            Value::String(s) => !s.is_empty(),
            Value::Pointer(p) => p.block_id != 0,
            Value::Array(a) => !a.is_empty(),
            Value::Void => false,
            Value::Manipulator(_) => false,
        }
    }

    pub fn to_i64(&self) -> i64 {
        match self {
            Value::Int(i) => *i as i64,
            Value::UInt(u) => *u as i64,
            Value::LongLong(l) => *l,
            Value::ULongLong(ul) => *ul as i64,
            Value::Float(f) => *f as i64,
            Value::Double(d) => *d as i64,
            Value::Char(c) => *c as u32 as i64,
            Value::Bool(b) => if *b { 1 } else { 0 },
            _ => 0,
        }
    }

    pub fn to_f64(&self) -> f64 {
        match self {
            Value::Double(d) => *d,
            Value::Float(f) => *f as f64,
            Value::Int(i) => *i as f64,
            Value::UInt(u) => *u as f64,
            Value::LongLong(l) => *l as f64,
            Value::ULongLong(ul) => *ul as f64,
            Value::Char(c) => *c as u32 as f64,
            Value::Bool(b) => if *b { 1.0 } else { 0.0 },
            _ => 0.0,
        }
    }

    pub fn format_for_stdout(&self) -> String {
        match self {
            Value::Int(i) => i.to_string(),
            Value::UInt(u) => u.to_string(),
            Value::LongLong(l) => l.to_string(),
            Value::ULongLong(ul) => ul.to_string(),
            Value::Float(f) => f.to_string(),
            Value::Double(d) => d.to_string(),
            Value::Char(c) => c.to_string(),
            Value::Bool(b) => (if *b { 1 } else { 0 }).to_string(), // C++ cout 默认输出 1 或 0
            Value::String(s) => s.clone(),
            Value::Pointer(p) => format!("0x{:x}", p.block_id * 16 + (p.offset as u32)),
            Value::Array(items) => {
                let s = items.iter().map(|it| it.format_for_stdout()).collect::<Vec<_>>().join(", ");
                format!("[{}]", s)
            }
            Value::Void => "".to_string(),
            Value::Manipulator(_) => "".to_string(),
        }
    }

    pub fn to_char(&self) -> char {
        match self {
            Value::Char(c) => *c,
            Value::Int(i) => (*i as u8) as char,
            Value::UInt(u) => (*u as u8) as char,
            Value::LongLong(l) => (*l as u8) as char,
            Value::ULongLong(ul) => (*ul as u8) as char,
            Value::String(s) => s.chars().next().unwrap_or('\0'),
            _ => '\0',
        }
    }

    pub fn type_name(&self) -> &'static str {
        match self {
            Value::Int(_) => "int",
            Value::UInt(_) => "unsigned int",
            Value::LongLong(_) => "long long",
            Value::ULongLong(_) => "unsigned long long",
            Value::Float(_) => "float",
            Value::Double(_) => "double",
            Value::Char(_) => "char",
            Value::Bool(_) => "bool",
            Value::String(_) => "string",
            Value::Pointer(_) => "pointer",
            Value::Array(_) => "array",
            Value::Void => "void",
            Value::Manipulator(_) => "manipulator",
        }
    }
}

impl PartialOrd for Value {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        match (self, other) {
            (Value::Int(a), Value::Int(b)) => a.partial_cmp(b),
            (Value::UInt(a), Value::UInt(b)) => a.partial_cmp(b),
            (Value::LongLong(a), Value::LongLong(b)) => a.partial_cmp(b),
            (Value::ULongLong(a), Value::ULongLong(b)) => a.partial_cmp(b),
            (Value::Float(a), Value::Float(b)) => a.partial_cmp(b),
            (Value::Double(a), Value::Double(b)) => a.partial_cmp(b),
            (Value::Char(a), Value::Char(b)) => a.partial_cmp(b),
            (Value::String(a), Value::String(b)) => a.partial_cmp(b),
            (Value::Bool(a), Value::Bool(b)) => a.partial_cmp(b),
            (a, b) => {
                let fa = a.to_f64();
                let fb = b.to_f64();
                fa.partial_cmp(&fb)
            }
        }
    }
}
