pub mod token;

use std::collections::HashSet;
use crate::diagnostics::{Diagnostic, Span};
use serde::{Deserialize, Serialize};
use token::{Token, TokenKind};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct HeaderInfo {
    pub included_headers: HashSet<String>,
    pub has_using_namespace_std: bool,
    pub has_bits_stdcxx: bool,
    pub has_std_header: bool,
    /// 命中了扩展包声明的专属头文件，用于自动判定为扩展模式
    pub has_extension_header: bool,
    /// 命中了扩展包声明的专属关键字/全局对象，用于自动判定为扩展模式
    pub has_extension_keywords: bool,
}

/// 扩展包在编译前提供给词法/语法分析器的提示：
/// 专属头文件名、专属关键字、专属全局对象名、专属内建类型名。
/// 核心解释器本身不认识任何具体扩展的名字。
#[derive(Debug, Clone, Copy, Default)]
pub struct ExtensionHints {
    pub headers: &'static [&'static str],
    pub keywords: &'static [&'static str],
    pub object_tags: &'static [&'static str],
    pub type_names: &'static [&'static str],
}

pub struct Lexer<'a> {
    source: &'a str,
    chars: Vec<(usize, char)>,
    cursor: usize,
    line: usize,
    col: usize,
    pub macro_map: std::collections::HashMap<String, Vec<TokenKind>>,
    pub header_info: HeaderInfo,
    hints: ExtensionHints,
}

impl<'a> Lexer<'a> {
    pub fn new(source: &'a str) -> Self {
        Self::with_hints(source, ExtensionHints::default())
    }

    pub fn with_hints(source: &'a str, hints: ExtensionHints) -> Self {
        let chars: Vec<(usize, char)> = source.char_indices().collect();
        Self {
            source,
            chars,
            cursor: 0,
            line: 1,
            col: 1,
            macro_map: std::collections::HashMap::new(),
            header_info: HeaderInfo::default(),
            hints,
        }
    }

    fn peek(&self) -> Option<char> {
        if self.cursor < self.chars.len() {
            Some(self.chars[self.cursor].1)
        } else {
            None
        }
    }

    fn peek_next(&self) -> Option<char> {
        if self.cursor + 1 < self.chars.len() {
            Some(self.chars[self.cursor + 1].1)
        } else {
            None
        }
    }

    fn advance(&mut self) -> Option<char> {
        if self.cursor < self.chars.len() {
            let (_, ch) = self.chars[self.cursor];
            self.cursor += 1;
            if ch == '\n' {
                self.line += 1;
                self.col = 1;
            } else {
                self.col += 1;
            }
            Some(ch)
        } else {
            None
        }
    }

    fn current_pos(&self) -> usize {
        if self.cursor < self.chars.len() {
            self.chars[self.cursor].0
        } else {
            self.source.len()
        }
    }

    pub fn tokenize(&mut self) -> Result<Vec<Token>, Diagnostic> {
        let mut tokens = Vec::new();

        loop {
            self.skip_whitespace_and_comments()?;

            if self.cursor >= self.chars.len() {
                let span = Span::new(self.line, self.col, self.line, self.col, self.current_pos(), self.current_pos());
                tokens.push(Token::new(TokenKind::Eof, span));
                break;
            }

            let start_line = self.line;
            let start_col = self.col;
            let start_pos = self.current_pos();

            let ch = self.advance().unwrap();

            // 预处理指令检查：#include, #define
            if ch == '#' {
                let token = self.lex_preprocessor(start_line, start_col, start_pos)?;
                if let Some(tok) = token {
                    tokens.push(tok);
                }
                continue;
            }

            let kind = match ch {
                '+' => {
                    if self.peek() == Some('+') {
                        self.advance();
                        TokenKind::PlusPlus
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::PlusEqual
                    } else {
                        TokenKind::Plus
                    }
                }
                '-' => {
                    if self.peek() == Some('-') {
                        self.advance();
                        TokenKind::MinusMinus
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::MinusEqual
                    } else if self.peek() == Some('>') {
                        self.advance();
                        TokenKind::Arrow
                    } else {
                        TokenKind::Minus
                    }
                }
                '*' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::StarEqual
                    } else {
                        TokenKind::Star
                    }
                }
                '/' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::SlashEqual
                    } else {
                        TokenKind::Slash
                    }
                }
                '%' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::PercentEqual
                    } else {
                        TokenKind::Percent
                    }
                }
                '=' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::EqualEqual
                    } else {
                        TokenKind::Equal
                    }
                }
                '!' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::ExclaimEqual
                    } else {
                        TokenKind::Exclaim
                    }
                }
                '<' => {
                    if self.peek() == Some('<') {
                        self.advance();
                        if self.peek() == Some('=') {
                            self.advance();
                            TokenKind::ShlEqual
                        } else {
                            TokenKind::Shl
                        }
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::LessEqual
                    } else {
                        TokenKind::Less
                    }
                }
                '>' => {
                    if self.peek() == Some('>') {
                        self.advance();
                        if self.peek() == Some('=') {
                            self.advance();
                            TokenKind::ShrEqual
                        } else {
                            TokenKind::Shr
                        }
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::GreaterEqual
                    } else {
                        TokenKind::Greater
                    }
                }
                '&' => {
                    if self.peek() == Some('&') {
                        self.advance();
                        TokenKind::AmpAmp
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::AmpEqual
                    } else {
                        TokenKind::Amp
                    }
                }
                '|' => {
                    if self.peek() == Some('|') {
                        self.advance();
                        TokenKind::PipePipe
                    } else if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::PipeEqual
                    } else {
                        TokenKind::Pipe
                    }
                }
                '^' => {
                    if self.peek() == Some('=') {
                        self.advance();
                        TokenKind::CaretEqual
                    } else {
                        TokenKind::Caret
                    }
                }
                '~' => TokenKind::Tilde,
                '?' => TokenKind::Question,
                ':' => {
                    if self.peek() == Some(':') {
                        self.advance();
                        TokenKind::ColonColon
                    } else {
                        TokenKind::Colon
                    }
                }
                ';' => TokenKind::Semicolon,
                ',' => TokenKind::Comma,
                '.' => TokenKind::Dot,
                '(' => TokenKind::OpenParen,
                ')' => TokenKind::CloseParen,
                '[' => TokenKind::OpenBracket,
                ']' => TokenKind::CloseBracket,
                '{' => TokenKind::OpenBrace,
                '}' => TokenKind::CloseBrace,

                '\'' => self.lex_char(start_line, start_col, start_pos)?,
                '"' => self.lex_string(start_line, start_col, start_pos)?,

                '0'..='9' => self.lex_number(ch, start_line, start_col, start_pos)?,

                'a'..='z' | 'A'..='Z' | '_' => self.lex_identifier_or_keyword(ch, start_line, start_col, start_pos)?,

                _ => {
                    let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                    return Err(Diagnostic::error(
                        format!("无法识别的字符 '{}'", ch),
                        span,
                    ));
                }
            };

            let end_line = self.line;
            let end_col = self.col;
            let end_pos = self.current_pos();
            let span = Span::new(start_line, start_col, end_line, end_col, start_pos, end_pos);
            if let TokenKind::Identifier(ref name) = kind {
                if let Some(replacement) = self.macro_map.get(name) {
                    for rk in replacement {
                        tokens.push(Token::new(rk.clone(), span));
                    }
                    continue;
                }
            }
            tokens.push(Token::new(kind, span));
        }

        Ok(tokens)
    }

    fn skip_whitespace_and_comments(&mut self) -> Result<(), Diagnostic> {
        loop {
            while let Some(ch) = self.peek() {
                if ch.is_whitespace() {
                    self.advance();
                } else {
                    break;
                }
            }

            // 单行注释 //
            if self.peek() == Some('/') && self.peek_next() == Some('/') {
                self.advance();
                self.advance();
                while let Some(ch) = self.peek() {
                    self.advance();
                    if ch == '\n' {
                        break;
                    }
                }
                continue;
            }

            // 块注释 /* ... */
            if self.peek() == Some('/') && self.peek_next() == Some('*') {
                let start_line = self.line;
                let start_col = self.col;
                let start_pos = self.current_pos();
                self.advance();
                self.advance();
                let mut closed = false;
                while let Some(ch) = self.peek() {
                    if ch == '*' && self.peek_next() == Some('/') {
                        self.advance();
                        self.advance();
                        closed = true;
                        break;
                    }
                    self.advance();
                }
                if !closed {
                    let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                    return Err(Diagnostic::error("块注释未闭合，缺少 '*/'", span));
                }
                continue;
            }

            break;
        }
        Ok(())
    }

    fn lex_preprocessor(&mut self, start_line: usize, start_col: usize, start_pos: usize) -> Result<Option<Token>, Diagnostic> {
        // 读取指令名称，例如 include 或 define
        let mut name = String::new();
        while let Some(ch) = self.peek() {
            if ch.is_alphabetic() {
                name.push(ch);
                self.advance();
            } else {
                break;
            }
        }

        if name == "include" {
            let mut header_str = String::new();
            while let Some(ch) = self.peek() {
                self.advance();
                if ch == '\n' {
                    break;
                }
                header_str.push(ch);
            }
            let trimmed = header_str.trim();
            let header_clean = if (trimmed.starts_with('<') && trimmed.ends_with('>'))
                || (trimmed.starts_with('"') && trimmed.ends_with('"'))
            {
                &trimmed[1..trimmed.len() - 1]
            } else {
                trimmed
            };
            let h = header_clean.trim().to_lowercase();
            if h == "bits/stdc++.h" {
                self.header_info.has_bits_stdcxx = true;
                self.header_info.has_std_header = true;
            } else if ["iostream", "iomanip", "ios", "sstream", "fstream", "cstdio", "algorithm", "string", "cmath", "vector", "queue", "stack", "deque", "set", "map", "unordered_map", "unordered_set", "cstring", "cctype", "climits", "cstdlib", "utility"].contains(&h.as_str()) {
                self.header_info.has_std_header = true;
            } else if self.hints.headers.contains(&h.as_str()) {
                self.header_info.has_extension_header = true;
            }
            self.header_info.included_headers.insert(h);
            Ok(None)
        } else if name == "define" {
            // 检查是否为 MAX_RECURSION_DEPTH
            while let Some(ch) = self.peek() {
                if ch.is_whitespace() && ch != '\n' {
                    self.advance();
                } else {
                    break;
                }
            }
            let mut macro_name = String::new();
            while let Some(ch) = self.peek() {
                if ch.is_alphanumeric() || ch == '_' {
                    macro_name.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }

            if macro_name == "MAX_RECURSION_DEPTH" {
                while let Some(ch) = self.peek() {
                    if ch.is_whitespace() && ch != '\n' {
                        self.advance();
                    } else {
                        break;
                    }
                }
                let mut val_str = String::new();
                while let Some(ch) = self.peek() {
                    if ch.is_ascii_digit() {
                        val_str.push(ch);
                        self.advance();
                    } else {
                        break;
                    }
                }
                if let Ok(limit) = val_str.parse::<usize>() {
                    let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                    return Ok(Some(Token::new(TokenKind::DirectiveMaxRecursionDepth(limit), span)));
                }
            } else if !macro_name.is_empty() {
                // 读取宏定义值直到行末或单行注释
                let mut def_str = String::new();
                while let Some(ch) = self.peek() {
                    if ch == '\n' {
                        break;
                    }
                    if ch == '/' && (self.peek_next() == Some('/') || self.peek_next() == Some('*')) {
                        break;
                    }
                    def_str.push(ch);
                    self.advance();
                }
                let trimmed = def_str.trim();
                if !trimmed.is_empty() {
                    let mut sub = Lexer::new(trimmed);
                    if let Ok(sub_tokens) = sub.tokenize() {
                        let kinds: Vec<TokenKind> = sub_tokens
                            .into_iter()
                            .filter(|t| t.kind != TokenKind::Eof)
                            .map(|t| t.kind)
                            .collect();
                        if !kinds.is_empty() {
                            self.macro_map.insert(macro_name, kinds);
                        }
                    }
                }
            }
            // 其余宏定义忽略到行末
            while let Some(ch) = self.peek() {
                self.advance();
                if ch == '\n' {
                    break;
                }
            }
            Ok(None)
        } else if name == "line" {
            // 解析 #line <number> ["filename"]
            while let Some(ch) = self.peek() {
                if ch.is_whitespace() && ch != '\n' {
                    self.advance();
                } else {
                    break;
                }
            }
            let mut line_str = String::new();
            while let Some(ch) = self.peek() {
                if ch.is_ascii_digit() {
                    line_str.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            // 消费当前行的剩余字符（包括可选的文件名），直到换行符
            while let Some(ch) = self.peek() {
                self.advance();
                if ch == '\n' {
                    break;
                }
            }
            if let Ok(new_line) = line_str.parse::<usize>() {
                // 此时已经跨过换行符，下一行的行号重置为 new_line
                self.line = new_line;
                self.col = 1;
            }
            Ok(None)
        } else {
            // 其余预处理指令忽略到行末
            while let Some(ch) = self.peek() {
                self.advance();
                if ch == '\n' {
                    break;
                }
            }
            Ok(None)
        }
    }

    fn lex_number(&mut self, first: char, _start_line: usize, _start_col: usize, _start_pos: usize) -> Result<TokenKind, Diagnostic> {
        let mut s = String::new();
        s.push(first);

        if first == '0' && (self.peek() == Some('x') || self.peek() == Some('X')) {
            s.push(self.advance().unwrap());
            while let Some(ch) = self.peek() {
                if ch.is_ascii_hexdigit() {
                    s.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            let mut suffix = String::new();
            while let Some(ch) = self.peek() {
                if ch == 'L' || ch == 'l' || ch == 'U' || ch == 'u' {
                    suffix.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            let is_ll = suffix.to_uppercase().contains("LL");
            let val = i64::from_str_radix(&s[2..], 16).unwrap_or(0);
            if is_ll || val > i32::MAX as i64 || val < i32::MIN as i64 {
                return Ok(TokenKind::LongLongLiteral(val));
            } else {
                return Ok(TokenKind::IntLiteral(val));
            }
        }

        let mut is_float = false;
        while let Some(ch) = self.peek() {
            if ch.is_ascii_digit() {
                s.push(ch);
                self.advance();
            } else if ch == '.' && !is_float {
                // 如果后面跟着点且下一个不是字母，则是浮点
                is_float = true;
                s.push(ch);
                self.advance();
            } else {
                break;
            }
        }

        // 科学计数法指数部分：2e5、1.5E-3、1e+9
        if matches!(self.peek(), Some('e' | 'E')) {
            let exp_ok = match self.peek_next() {
                Some(c) if c.is_ascii_digit() => true,
                Some('+' | '-') => self.chars.get(self.cursor + 2).map_or(false, |&(_, c)| c.is_ascii_digit()),
                _ => false,
            };
            if exp_ok {
                is_float = true;
                s.push(self.advance().unwrap());
                if matches!(self.peek(), Some('+' | '-')) {
                    s.push(self.advance().unwrap());
                }
                while let Some(ch) = self.peek() {
                    if !ch.is_ascii_digit() {
                        break;
                    }
                    s.push(ch);
                    self.advance();
                }
            }
        }

        if is_float {
            while let Some(ch) = self.peek() {
                if matches!(ch, 'f' | 'F' | 'l' | 'L') {
                    self.advance();
                } else {
                    break;
                }
            }
            let val = s.parse::<f64>().unwrap_or(0.0);
            Ok(TokenKind::FloatLiteral(val))
        } else {
            let mut suffix = String::new();
            while let Some(ch) = self.peek() {
                if ch == 'L' || ch == 'l' || ch == 'U' || ch == 'u' {
                    suffix.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            let is_ll = suffix.to_uppercase().contains("LL");
            let val = s.parse::<i64>().unwrap_or(0);
            if is_ll || val > i32::MAX as i64 || val < i32::MIN as i64 {
                Ok(TokenKind::LongLongLiteral(val))
            } else {
                Ok(TokenKind::IntLiteral(val))
            }
        }
    }

    fn lex_char(&mut self, start_line: usize, start_col: usize, start_pos: usize) -> Result<TokenKind, Diagnostic> {
        let ch = match self.advance() {
            Some('\\') => match self.advance() {
                Some('n') => '\n',
                Some('t') => '\t',
                Some('0') => '\0',
                Some('\\') => '\\',
                Some('\'') => '\'',
                Some('"') => '"',
                Some(other) => other,
                None => {
                    let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                    return Err(Diagnostic::error("字符字面量意外结束", span));
                }
            },
            Some('\'') => {
                let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                return Err(Diagnostic::error("空的字符字面量 ''", span));
            }
            Some(c) => c,
            None => {
                let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                return Err(Diagnostic::error("字符字面量未闭合", span));
            }
        };

        if self.advance() != Some('\'') {
            let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
            return Err(Diagnostic::error("字符字面量格式错误，缺少闭合单引号 '\''", span));
        }

        Ok(TokenKind::CharLiteral(ch))
    }

    fn lex_string(&mut self, start_line: usize, start_col: usize, start_pos: usize) -> Result<TokenKind, Diagnostic> {
        let mut s = String::new();
        loop {
            match self.advance() {
                Some('"') => break,
                Some('\\') => match self.advance() {
                    Some('n') => s.push('\n'),
                    Some('t') => s.push('\t'),
                    Some('0') => s.push('\0'),
                    Some('\\') => s.push('\\'),
                    Some('"') => s.push('"'),
                    Some('\'') => s.push('\''),
                    Some(c) => s.push(c),
                    None => {
                        let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                        return Err(Diagnostic::error("字符串字面量转义未完成", span));
                    }
                },
                Some(c) => s.push(c),
                None => {
                    let span = Span::new(start_line, start_col, self.line, self.col, start_pos, self.current_pos());
                    return Err(Diagnostic::error("字符串字面量未闭合，缺少双引号 '\"'", span));
                }
            }
        }
        Ok(TokenKind::StringLiteral(s))
    }

    fn lex_identifier_or_keyword(&mut self, first: char, _start_line: usize, _start_col: usize, _start_pos: usize) -> Result<TokenKind, Diagnostic> {
        let mut ident = String::new();
        ident.push(first);

        while let Some(ch) = self.peek() {
            if ch.is_alphanumeric() || ch == '_' {
                ident.push(ch);
                self.advance();
            } else {
                break;
            }
        }

        // 处理 using namespace std; 语句并整句跳过，同时拦截 use namespace std; 常见错误
        if ident == "using" || ident == "use" {
            let is_use_typo = ident == "use";
            let saved_cursor = self.cursor;
            let saved_line = self.line;
            let saved_col = self.col;
            self.skip_whitespace_and_comments()?;
            let mut next_word = String::new();
            while let Some(ch) = self.peek() {
                if ch.is_alphabetic() {
                    next_word.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            if next_word == "namespace" {
                if is_use_typo {
                    let span = Span::new(_start_line, _start_col, self.line, self.col, _start_pos, self.current_pos());
                    return Err(Diagnostic::error(
                        "语法错误：C++ 中声明命名空间的关键字是 'using'，而不是 'use'！请修正为 'using namespace std;'。",
                        span,
                    ));
                }
                self.skip_whitespace_and_comments()?;
                let mut ns = String::new();
                while let Some(ch) = self.peek() {
                    if ch.is_alphabetic() {
                        ns.push(ch);
                        self.advance();
                    } else {
                        break;
                    }
                }
                if ns == "std" {
                    self.header_info.has_using_namespace_std = true;
                }
                self.skip_whitespace_and_comments()?;
                if self.peek() == Some(';') {
                    self.advance(); // 吃掉分号
                    // 成功跳过 using namespace std; 递归获取下一个 Token
                    if self.cursor < self.chars.len() {
                        self.skip_whitespace_and_comments()?;
                        if let Some(next_ch) = self.advance() {
                            let s_line = self.line;
                            let s_col = self.col;
                            let s_pos = self.current_pos();
                            if next_ch.is_alphabetic() || next_ch == '_' {
                                return self.lex_identifier_or_keyword(next_ch, s_line, s_col, s_pos);
                            }
                        }
                    }
                    return Ok(TokenKind::Eof);
                }
            }
            // 若不是，回滚
            self.cursor = saved_cursor;
            self.line = saved_line;
            self.col = saved_col;
        }

        // 处理 std:: 前缀，例如 std::cout 或 std::vector
        if ident == "std" && self.peek() == Some(':') && self.peek_next() == Some(':') {
            self.advance(); // ':'
            self.advance(); // ':'
            let mut sub_ident = String::new();
            while let Some(ch) = self.peek() {
                if ch.is_alphanumeric() || ch == '_' {
                    sub_ident.push(ch);
                    self.advance();
                } else {
                    break;
                }
            }
            ident = sub_ident;
        }

        let kind = match ident.as_str() {
            "int" => TokenKind::KwInt,
            "long" => {
                // 处理 long long
                let saved_cursor = self.cursor;
                let saved_line = self.line;
                let saved_col = self.col;
                let _ = self.skip_whitespace_and_comments();
                let mut next_w = String::new();
                while let Some(ch) = self.peek() {
                    if ch.is_alphabetic() {
                        next_w.push(ch);
                        self.advance();
                    } else {
                        break;
                    }
                }
                if next_w == "long" {
                    TokenKind::KwLong
                } else {
                    self.cursor = saved_cursor;
                    self.line = saved_line;
                    self.col = saved_col;
                    TokenKind::KwLong
                }
            }
            "double" => TokenKind::KwDouble,
            "float" => TokenKind::KwFloat,
            "char" => TokenKind::KwChar,
            "bool" => TokenKind::KwBool,
            "void" => TokenKind::KwVoid,
            "string" => TokenKind::KwString,
            "vector" => TokenKind::KwVector,
            "pair" => TokenKind::KwPair,
            "struct" => TokenKind::KwStruct,
            "template" => TokenKind::KwTemplate,
            "typename" => TokenKind::KwTypename,
            "class" => TokenKind::KwClass,
            "if" => TokenKind::KwIf,
            "else" => TokenKind::KwElse,
            "do" => TokenKind::KwDo,
            "while" => TokenKind::KwWhile,
            "for" => TokenKind::KwFor,
            "return" => TokenKind::KwReturn,
            "break" => TokenKind::KwBreak,
            "continue" => TokenKind::KwContinue,
            "true" => TokenKind::KwTrue,
            "false" => TokenKind::KwFalse,
            "const" => TokenKind::KwConst,
            "sizeof" => TokenKind::KwSizeof,
            "auto" => TokenKind::KwAuto,
            "unsigned" => TokenKind::KwUnsigned,
            _ => {
                match ident.as_str() {
                    // 通用系统调用通道：属于内核协议，不属于任何具体扩展
                    "__host_syscall" | "host_syscall" | "syscall" | "host_call" => {
                        self.header_info.has_extension_keywords = true;
                    }
                    other => {
                        // 扩展包声明的专属关键字
                        if self.hints.keywords.contains(&other) {
                            self.header_info.has_extension_keywords = true;
                        } else if self.hints.object_tags.contains(&other) {
                            // 扩展包声明的全局对象后面紧跟成员访问，判定为扩展代码
                            let mut p_cursor = self.cursor;
                            while p_cursor < self.chars.len() && self.chars[p_cursor].1.is_whitespace() {
                                p_cursor += 1;
                            }
                            if p_cursor < self.chars.len() && self.chars[p_cursor].1 == '.' {
                                self.header_info.has_extension_keywords = true;
                            }
                        }
                    }
                }
                TokenKind::Identifier(ident)
            }
        };

        Ok(kind)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_skip_includes_and_using() {
        let code = r#"
            #include <iostream>
            #include <vector>
            using namespace std;
            int a = 10;
        "#;
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        assert_eq!(tokens[0].kind, TokenKind::KwInt);
        assert_eq!(tokens[1].kind, TokenKind::Identifier("a".to_string()));
        assert_eq!(tokens[2].kind, TokenKind::Equal);
        assert_eq!(tokens[3].kind, TokenKind::IntLiteral(10));
        assert_eq!(tokens[4].kind, TokenKind::Semicolon);
    }

    #[test]
    fn test_std_prefix_stripped() {
        let code = "std::cout << 42;";
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        assert_eq!(tokens[0].kind, TokenKind::Identifier("cout".to_string()));
        assert_eq!(tokens[1].kind, TokenKind::Shl);
        assert_eq!(tokens[2].kind, TokenKind::IntLiteral(42));
    }

    #[test]
    fn test_recursion_depth_macro() {
        let code = "#define MAX_RECURSION_DEPTH 2500\nint main() {}";
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        assert_eq!(tokens[0].kind, TokenKind::DirectiveMaxRecursionDepth(2500));
        assert_eq!(tokens[1].kind, TokenKind::KwInt);
    }

    #[test]
    fn test_line_directive_resets_line_number() {
        let code = "// line 1\n// line 2\n#line 1 \"main.cpp\"\nint a = 1;";
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        assert_eq!(tokens[0].kind, TokenKind::KwInt);
        assert_eq!(tokens[0].span.start_line, 1);
        assert_eq!(tokens[1].kind, TokenKind::Identifier("a".to_string()));
        assert_eq!(tokens[1].span.start_line, 1);
    }

    #[test]
    fn test_scientific_notation() {
        let code = "const int MAXN = 2e5; 1.5E-3 1e+9 2e x 1.0f 2.5F 3.14L 2e5f";
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        assert_eq!(tokens[4].kind, TokenKind::FloatLiteral(2e5));
        assert_eq!(tokens[5].kind, TokenKind::Semicolon);
        assert_eq!(tokens[6].kind, TokenKind::FloatLiteral(1.5e-3));
        assert_eq!(tokens[7].kind, TokenKind::FloatLiteral(1e9));
        // 'e' 后无数字时不是指数，保持原行为
        assert_eq!(tokens[8].kind, TokenKind::IntLiteral(2));
        assert_eq!(tokens[9].kind, TokenKind::Identifier("e".to_string()));
        assert_eq!(tokens[10].kind, TokenKind::Identifier("x".to_string()));
        assert_eq!(tokens[11].kind, TokenKind::FloatLiteral(1.0));
        assert_eq!(tokens[12].kind, TokenKind::FloatLiteral(2.5));
        assert_eq!(tokens[13].kind, TokenKind::FloatLiteral(3.14));
        assert_eq!(tokens[14].kind, TokenKind::FloatLiteral(2e5));
    }
}
