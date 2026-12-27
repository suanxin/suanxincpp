use crate::diagnostics::Span;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum TokenKind {
    // 关键字
    KwInt,
    KwLong,
    KwDouble,
    KwFloat,
    KwChar,
    KwBool,
    KwVoid,
    KwString,
    KwVector,
    KwPair,
    KwStruct,
    KwTemplate,
    KwTypename,
    KwClass,
    KwIf,
    KwElse,
    KwDo,
    KwWhile,
    KwFor,
    KwReturn,
    KwBreak,
    KwContinue,
    KwTrue,
    KwFalse,
    KwConst,
    KwSizeof,
    KwAuto,
    KwUnsigned,

    // 预处理或元标识
    DirectiveMaxRecursionDepth(usize),

    // 标识符
    Identifier(String),

    // 字面量
    IntLiteral(i64),
    LongLongLiteral(i64),
    FloatLiteral(f64),
    CharLiteral(char),
    StringLiteral(String),

    // 双字符及多字符运算符
    PlusPlus,       // ++
    MinusMinus,     // --
    EqualEqual,     // ==
    ExclaimEqual,   // !=
    LessEqual,      // <=
    GreaterEqual,   // >=
    AmpAmp,         // &&
    PipePipe,       // ||
    Shl,            // <<
    Shr,            // >>
    ShlEqual,       // <<=
    ShrEqual,       // >>=
    AmpEqual,       // &=
    PipeEqual,      // |=
    CaretEqual,     // ^=
    PlusEqual,      // +=
    MinusEqual,     // -=
    StarEqual,      // *=
    SlashEqual,     // /=
    PercentEqual,   // %=
    Arrow,          // ->
    ColonColon,     // ::

    // 单字符运算符与分隔符
    Plus,           // +
    Minus,          // -
    Star,           // *
    Slash,          // /
    Percent,        // %
    Equal,          // =
    Exclaim,        // !
    Less,           // <
    Greater,        // >
    Amp,            // &
    Pipe,           // |
    Caret,          // ^
    Tilde,          // ~
    Question,       // ?
    Colon,          // :
    Semicolon,      // ;
    Comma,          // ,
    Dot,            // .

    // 括号
    OpenParen,      // (
    CloseParen,     // )
    OpenBracket,    // [
    CloseBracket,   // ]
    OpenBrace,      // {
    CloseBrace,     // }

    // 结束标记
    Eof,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Token {
    pub kind: TokenKind,
    pub span: Span,
}

impl Token {
    pub fn new(kind: TokenKind, span: Span) -> Self {
        Self { kind, span }
    }
}
