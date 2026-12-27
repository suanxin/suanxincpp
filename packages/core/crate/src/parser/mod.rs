use crate::ast::*;
use crate::diagnostics::{Diagnostic, Span};
use crate::lexer::token::{Token, TokenKind};
use std::collections::HashMap;

pub struct Parser {
    tokens: Vec<Token>,
    cursor: usize,
    known_structs: Vec<String>,
    pub active_template_params: Vec<String>,
    pub const_values: HashMap<String, i64>,
    pub var_types: HashMap<String, Type>,
    pub header_info: Option<crate::lexer::HeaderInfo>,
    /// 扩展包声明的内建类型名（由 VmExtension::lexer_hints 提供）
    extension_types: &'static [&'static str],
}

impl Parser {
    pub fn new(tokens: Vec<Token>) -> Self {
        Self {
            tokens,
            cursor: 0,
            known_structs: Vec::new(),
            active_template_params: Vec::new(),
            const_values: HashMap::new(),
            var_types: HashMap::new(),
            header_info: None,
            extension_types: &[],
        }
    }

    pub fn with_header_info(mut self, header_info: crate::lexer::HeaderInfo) -> Self {
        self.header_info = Some(header_info);
        self
    }

    pub fn with_extension_types(mut self, type_names: &'static [&'static str]) -> Self {
        self.extension_types = type_names;
        self
    }

    pub fn eval_const_expr(&self, expr: &Expr) -> Option<i64> {
        match expr {
            Expr::Literal(Literal::Int(v), _) => Some(*v),
            Expr::Literal(Literal::LongLong(v), _) => Some(*v),
            Expr::Literal(Literal::Bool(b), _) => Some(if *b { 1 } else { 0 }),
            Expr::Literal(Literal::Char(c), _) => Some(*c as i64),
            // 整数值的浮点字面量（如 2e5、1e5+5 中的 1e5）可作常量；非整数如 2.5 不参与
            Expr::Literal(Literal::Float(v), _) if v.fract() == 0.0 => Some(*v as i64),
            Expr::Variable(name, _) => self.const_values.get(name).copied(),
            Expr::Binary { op, left, right, .. } => {
                let l = self.eval_const_expr(left)?;
                let r = self.eval_const_expr(right)?;
                match op {
                    BinaryOp::Add => Some(l + r),
                    BinaryOp::Sub => Some(l - r),
                    BinaryOp::Mul => Some(l * r),
                    BinaryOp::Div => if r != 0 { Some(l / r) } else { None },
                    BinaryOp::Mod => if r != 0 { Some(l % r) } else { None },
                    BinaryOp::Shl | BinaryOp::StreamOut => Some(l << r),
                    BinaryOp::Shr | BinaryOp::StreamIn => Some(l >> r),
                    BinaryOp::BitAnd => Some(l & r),
                    BinaryOp::BitOr => Some(l | r),
                    BinaryOp::BitXor => Some(l ^ r),
                    BinaryOp::Comma => Some(r),
                    _ => None,
                }
            }
            Expr::Unary { op, operand, .. } => {
                let v = self.eval_const_expr(operand)?;
                match op {
                    UnaryOp::Neg => Some(-v),
                    UnaryOp::Not => Some(if v == 0 { 1 } else { 0 }),
                    UnaryOp::BitNot => Some(!v),
                    _ => None,
                }
            }
            Expr::Cast { expr, .. } => self.eval_const_expr(expr),
            _ => None,
        }
    }

    pub fn type_size_in_bytes(&self, t: &Type) -> i64 {
        match t {
            Type::Char | Type::Bool => 1,
            Type::Int | Type::UInt | Type::Float => 4,
            Type::LongLong | Type::ULongLong | Type::Double => 8,
            Type::Pointer(_) => 8,
            Type::Array(inner, count) => {
                let elem_size = self.type_size_in_bytes(inner);
                (elem_size * (*count as i64)).max(elem_size)
            }
            Type::Pair(t1, t2) => self.type_size_in_bytes(t1) + self.type_size_in_bytes(t2),
            Type::Vector(_) | Type::Stack(_) | Type::Queue(_) | Type::PriorityQueue(_, _) | Type::Map(_, _) | Type::UnorderedMap(_, _) => 8,
            Type::TemplateParam(_) => 8,
            _ => 4,
        }
    }

    fn previous(&self) -> &Token {
        if self.cursor > 0 {
            &self.tokens[self.cursor - 1]
        } else {
            &self.tokens[0]
        }
    }

    fn peek(&self) -> &Token {
        if self.cursor < self.tokens.len() {
            &self.tokens[self.cursor]
        } else {
            self.tokens.last().unwrap()
        }
    }

    fn peek_kind(&self) -> &TokenKind {
        &self.peek().kind
    }

    #[allow(dead_code)]
    fn peek_next(&self) -> Option<&Token> {
        if self.cursor + 1 < self.tokens.len() {
            Some(&self.tokens[self.cursor + 1])
        } else {
            None
        }
    }

    fn advance(&mut self) -> Token {
        let tok = self.peek().clone();
        if self.cursor < self.tokens.len() {
            self.cursor += 1;
        }
        tok
    }

    fn check(&self, kind: &TokenKind) -> bool {
        self.peek_kind() == kind
    }

    fn match_token(&mut self, kind: &TokenKind) -> bool {
        if self.check(kind) {
            self.advance();
            true
        } else {
            false
        }
    }

    fn expect(&mut self, kind: &TokenKind, msg: &str) -> Result<Token, Diagnostic> {
        if self.check(kind) {
            Ok(self.advance())
        } else {
            let tok = self.peek();
            Err(Diagnostic::error(msg, tok.span))
        }
    }

    fn expect_greater(&mut self, msg: &str) -> Result<Token, Diagnostic> {
        if self.check(&TokenKind::Greater) {
            Ok(self.advance())
        } else if self.check(&TokenKind::Shr) {
            let tok = self.advance();
            self.tokens.insert(
                self.cursor,
                Token {
                    kind: TokenKind::Greater,
                    span: tok.span,
                },
            );
            Ok(Token {
                kind: TokenKind::Greater,
                span: tok.span,
            })
        } else {
            let tok = self.peek();
            Err(Diagnostic::error(msg, tok.span))
        }
    }

    pub fn parse_program(&mut self) -> Result<Program, Diagnostic> {
        let mut structs = Vec::new();
        let mut functions = Vec::new();
        let mut template_functions = Vec::new();
        let mut globals = Vec::new();
        let mut max_recursion_depth = None;

        while !self.check(&TokenKind::Eof) {
            // 宏指令提取
            if let TokenKind::DirectiveMaxRecursionDepth(depth) = self.peek_kind() {
                max_recursion_depth = Some(*depth);
                self.advance();
                continue;
            }

            // 结构体定义 struct Point { ... };
            if self.check(&TokenKind::KwStruct) {
                let s = self.parse_struct_def()?;
                if !self.known_structs.contains(&s.name) {
                    self.known_structs.push(s.name.clone());
                }
                structs.push(s);
                continue;
            }

            // 函数模板 template <typename T> ... 或 template <class T> ...
            if self.check(&TokenKind::KwTemplate) {
                let t_fn = self.parse_template_function()?;
                template_functions.push(t_fn);
                continue;
            }

            // 尝试查看是否为函数或全局变量
            if self.is_type_ahead() {
                let parsed = self.parse_function_or_global()?;
                match parsed {
                    TopLevelItem::Function(f) => functions.push(f),
                    TopLevelItem::Globals(g) => globals.push(g),
                }
            } else if self.match_token(&TokenKind::Semicolon) {
                // 空语句忽略
                continue;
            } else {
                let tok = self.peek();
                return Err(Diagnostic::error(
                    format!("非法的顶层声明，遇到未知标记: {:?}", tok.kind),
                    tok.span,
                ));
            }
        }

        Ok(Program {
            structs,
            functions,
            template_functions,
            globals,
            max_recursion_depth,
            header_info: self.header_info.clone(),
        })
    }

    fn resolve_builtin_type_alias(name: &str) -> Option<Type> {
        match name {
            "size_t" | "uint64_t" => Some(Type::ULongLong),
            "ssize_t" | "ptrdiff_t" | "int64_t" => Some(Type::LongLong),
            "int32_t" => Some(Type::Int),
            "uint32_t" => Some(Type::UInt),
            _ => None,
        }
    }

    fn is_type_ahead(&self) -> bool {
        match self.peek_kind() {
            TokenKind::KwConst
            | TokenKind::KwAuto
            | TokenKind::KwInt
            | TokenKind::KwUnsigned
            | TokenKind::KwLong
            | TokenKind::KwDouble
            | TokenKind::KwFloat
            | TokenKind::KwChar
            | TokenKind::KwBool
            | TokenKind::KwVoid
            | TokenKind::KwString
            | TokenKind::KwVector
            | TokenKind::KwPair
            | TokenKind::KwStruct => true,
            TokenKind::Identifier(ref name) => {
                if Self::resolve_builtin_type_alias(name).is_some() || self.active_template_params.contains(name) {
                    true
                } else if name == "map" || name == "unordered_map" || name == "stack" || name == "queue" || name == "priority_queue" {
                    if let Some(next_tok) = self.peek_next() {
                        matches!(next_tok.kind, TokenKind::Less)
                    } else {
                        false
                    }
                } else if self.known_structs.contains(name) || name == "pair" {
                    true
                } else if self.extension_types.contains(&name.as_str()) {
                    if let Some(next_tok) = self.peek_next() {
                        matches!(next_tok.kind, TokenKind::Identifier(_) | TokenKind::Star | TokenKind::Amp)
                    } else {
                        false
                    }
                } else {
                    false
                }
            }
            _ => false,
        }
    }

    fn is_c_style_cast_ahead(&self) -> bool {
        if !self.is_type_ahead() {
            return false;
        }
        if let Some(next_tok) = self.peek_next() {
            if matches!(next_tok.kind, TokenKind::OpenParen | TokenKind::ColonColon) {
                return false;
            }
        }
        true
    }

    fn check_unsupported_decl_ahead(&self) -> Option<Diagnostic> {
        let tok = self.peek();
        let name = match &tok.kind {
            TokenKind::Identifier(n) => n,
            _ => return None,
        };
        if matches!(
            name.as_str(),
            "static"
                | "typedef"
                | "using"
                | "constexpr"
                | "extern"
                | "register"
                | "volatile"
                | "mutable"
                | "inline"
                | "signed"
                | "short"
                | "enum"
                | "union"
                | "namespace"
                | "class"
                | "typename"
                | "decltype"
        ) {
            return Some(Diagnostic::error(
                format!(
                    "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持 '{}' 声明或类型语法，已触发云端降级",
                    name
                ),
                tok.span,
            ));
        }

        if matches!(self.peek_next().map(|t| &t.kind), Some(TokenKind::Less)) {
            let mut depth: i32 = 0;
            let mut idx = self.cursor + 1;
            while idx < self.tokens.len() {
                match &self.tokens[idx].kind {
                    TokenKind::Less => depth += 1,
                    TokenKind::Greater => {
                        depth -= 1;
                        if depth == 0 {
                            let close_tok = &self.tokens[idx];
                            if let Some(after_tok) = self.tokens.get(idx + 1) {
                                if after_tok.span.start_line == close_tok.span.end_line
                                    && matches!(
                                        after_tok.kind,
                                        TokenKind::Identifier(_)
                                            | TokenKind::Star
                                            | TokenKind::Amp
                                            | TokenKind::ColonColon
                                    )
                                {
                                    return Some(Diagnostic::error(
                                        format!(
                                            "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持模板类型 '{}'，已触发云端降级",
                                            name
                                        ),
                                        tok.span,
                                    ));
                                }
                            }
                            return None;
                        }
                    }
                    TokenKind::Shr => {
                        if depth >= 2 {
                            depth -= 2;
                            if depth == 0 {
                                let close_tok = &self.tokens[idx];
                                if let Some(after_tok) = self.tokens.get(idx + 1) {
                                    if after_tok.span.start_line == close_tok.span.end_line
                                        && matches!(
                                            after_tok.kind,
                                            TokenKind::Identifier(_)
                                                | TokenKind::Star
                                                | TokenKind::Amp
                                                | TokenKind::ColonColon
                                        )
                                    {
                                        return Some(Diagnostic::error(
                                            format!(
                                                "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持模板类型 '{}'，已触发云端降级",
                                                name
                                            ),
                                            tok.span,
                                        ));
                                    }
                                }
                                return None;
                            }
                        } else {
                            return None;
                        }
                    }
                    TokenKind::Semicolon
                    | TokenKind::OpenBrace
                    | TokenKind::CloseBrace
                    | TokenKind::CloseParen
                    | TokenKind::Eof => return None,
                    _ => {}
                }
                idx += 1;
            }
        }

        None
    }

    fn check_unsupported_type_decl_after_expr(&self, expr: &Expr) -> Option<Diagnostic> {
        let (type_name, expr_span) = match expr {
            Expr::Variable(n, s) => (n, s),
            _ => return None,
        };
        if self.var_types.contains_key(type_name)
            || matches!(type_name.as_str(), "cin" | "cout" | "cerr" | "clog" | "endl")
        {
            return None;
        }
        let next_tok = self.peek();
        if !matches!(next_tok.kind, TokenKind::Identifier(_))
            || expr_span.end_line != next_tok.span.start_line
        {
            return None;
        }
        if matches!(
            self.peek_next().map(|t| &t.kind),
            Some(
                TokenKind::Equal
                    | TokenKind::Semicolon
                    | TokenKind::Comma
                    | TokenKind::OpenParen
                    | TokenKind::OpenBracket
                    | TokenKind::OpenBrace
            )
        ) {
            return Some(Diagnostic::error(
                format!(
                    "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持类型 '{}' 的变量声明，已触发云端降级",
                    type_name
                ),
                expr_span.merge(&next_tok.span),
            ));
        }
        None
    }

    fn is_template_call_ahead(&self) -> bool {
        let cur = self.cursor;
        if cur + 3 < self.tokens.len() {
            matches!(
                self.tokens[cur + 1].kind,
                TokenKind::KwInt
                    | TokenKind::KwLong
                    | TokenKind::KwFloat
                    | TokenKind::KwDouble
                    | TokenKind::KwChar
                    | TokenKind::KwBool
                    | TokenKind::KwString
                    | TokenKind::Identifier(_)
            ) && matches!(self.tokens[cur + 2].kind, TokenKind::Greater)
                && matches!(self.tokens[cur + 3].kind, TokenKind::OpenParen)
        } else {
            false
        }
    }

    fn is_range_for_ahead(&self) -> bool {
        let mut depth_paren = 0;
        let mut depth_bracket = 0;
        let mut depth_brace = 0;
        let mut question_count = 0;
        let mut idx = self.cursor;

        while idx < self.tokens.len() {
            match &self.tokens[idx].kind {
                TokenKind::OpenParen => depth_paren += 1,
                TokenKind::CloseParen => {
                    if depth_paren == 0 {
                        break;
                    }
                    depth_paren -= 1;
                }
                TokenKind::OpenBracket => depth_bracket += 1,
                TokenKind::CloseBracket => {
                    if depth_bracket > 0 {
                        depth_bracket -= 1;
                    }
                }
                TokenKind::OpenBrace => depth_brace += 1,
                TokenKind::CloseBrace => {
                    if depth_brace > 0 {
                        depth_brace -= 1;
                    }
                }
                TokenKind::Question => {
                    if depth_paren == 0 && depth_bracket == 0 && depth_brace == 0 {
                        question_count += 1;
                    }
                }
                TokenKind::Colon => {
                    if depth_paren == 0 && depth_bracket == 0 && depth_brace == 0 {
                        if question_count > 0 {
                            question_count -= 1;
                        } else {
                            return true;
                        }
                    }
                }
                TokenKind::Semicolon => {
                    if depth_paren == 0 && depth_bracket == 0 && depth_brace == 0 {
                        return false;
                    }
                }
                TokenKind::Eof => break,
                _ => {}
            }
            idx += 1;
        }
        false
    }

    fn parse_type(&mut self) -> Result<Type, Diagnostic> {
        self.match_token(&TokenKind::KwConst);
        let base_type = match self.peek_kind() {
            TokenKind::KwAuto => {
                self.advance();
                Type::Auto
            }
            TokenKind::KwInt => {
                self.advance();
                Type::Int
            }
            TokenKind::KwUnsigned => {
                self.advance();
                if self.match_token(&TokenKind::KwInt) {
                    Type::UInt
                } else if self.match_token(&TokenKind::KwLong) {
                    self.match_token(&TokenKind::KwInt);
                    Type::ULongLong
                } else if self.match_token(&TokenKind::KwChar) {
                    Type::Char
                } else if matches!(self.peek_kind(), TokenKind::Identifier(name) if name == "short") {
                    return Err(Diagnostic::error(
                        "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持类型 'unsigned short'，已触发云端降级",
                        self.peek().span,
                    ));
                } else {
                    Type::UInt
                }
            }
            TokenKind::KwLong => {
                self.advance();
                if self.match_token(&TokenKind::KwDouble) {
                    Type::Double
                } else {
                    self.match_token(&TokenKind::KwInt);
                    Type::LongLong
                }
            }
            TokenKind::KwDouble => {
                self.advance();
                Type::Double
            }
            TokenKind::KwFloat => {
                self.advance();
                Type::Float
            }
            TokenKind::KwChar => {
                self.advance();
                Type::Char
            }
            TokenKind::KwBool => {
                self.advance();
                Type::Bool
            }
            TokenKind::KwVoid => {
                self.advance();
                Type::Void
            }
            TokenKind::KwString => {
                self.advance();
                Type::String
            }
            TokenKind::KwVector => {
                self.advance();
                self.expect(&TokenKind::Less, "vector 后面缺少 '<'")?;
                let inner = self.parse_type()?;
                self.expect_greater("vector 后面缺少 '>'")?;
                Type::Vector(Box::new(inner))
            }
            TokenKind::KwPair => {
                self.advance();
                self.expect(&TokenKind::Less, "pair 后面缺少 '<'")?;
                let t1 = self.parse_type()?;
                self.expect(&TokenKind::Comma, "pair 两个类型参数之间缺少 ','")?;
                let t2 = self.parse_type()?;
                self.expect_greater("pair 后面缺少 '>'")?;
                Type::Pair(Box::new(t1), Box::new(t2))
            }
            TokenKind::Identifier(name) if name == "pair" => {
                self.advance();
                self.expect(&TokenKind::Less, "pair 后面缺少 '<'")?;
                let t1 = self.parse_type()?;
                self.expect(&TokenKind::Comma, "pair 两个类型参数之间缺少 ','")?;
                let t2 = self.parse_type()?;
                self.expect_greater("pair 后面缺少 '>'")?;
                Type::Pair(Box::new(t1), Box::new(t2))
            }
            TokenKind::Identifier(name) if name == "map" || name == "unordered_map" => {
                let is_unord = name == "unordered_map";
                self.advance();
                self.expect(
                    &TokenKind::Less,
                    if is_unord { "unordered_map 后面缺少 '<'" } else { "map 后面缺少 '<'" },
                )?;
                let t1 = self.parse_type()?;
                self.expect(
                    &TokenKind::Comma,
                    if is_unord { "unordered_map 两个类型参数之间缺少 ','" } else { "map 两个类型参数之间缺少 ','" },
                )?;
                let t2 = self.parse_type()?;
                self.expect_greater(
                    if is_unord { "unordered_map 后面缺少 '>'" } else { "map 后面缺少 '>'" },
                )?;
                if is_unord {
                    Type::UnorderedMap(Box::new(t1), Box::new(t2))
                } else {
                    Type::Map(Box::new(t1), Box::new(t2))
                }
            }
            TokenKind::Identifier(name) if name == "stack" || name == "queue" => {
                let is_queue = name == "queue";
                self.advance();
                self.expect(
                    &TokenKind::Less,
                    if is_queue { "queue 后面缺少 '<'" } else { "stack 后面缺少 '<'" },
                )?;
                let inner = self.parse_type()?;
                self.expect_greater(
                    if is_queue { "queue 后面缺少 '>'" } else { "stack 后面缺少 '>'" },
                )?;
                if is_queue {
                    Type::Queue(Box::new(inner))
                } else {
                    Type::Stack(Box::new(inner))
                }
            }
            TokenKind::Identifier(name) if name == "priority_queue" => {
                self.advance();
                self.expect(&TokenKind::Less, "priority_queue 后面缺少 '<'")?;
                let elem_type = self.parse_type()?;
                let mut is_min_heap = false;
                if self.check(&TokenKind::Comma) {
                    self.advance(); // ','
                    let _container_type = self.parse_type()?;
                    if self.check(&TokenKind::Comma) {
                        self.advance(); // ','
                        if let TokenKind::Identifier(comp_name) = self.peek_kind() {
                            let comp = comp_name.clone();
                            self.advance();
                            if comp == "greater" {
                                is_min_heap = true;
                            }
                            if self.check(&TokenKind::Less) {
                                self.advance();
                                let _ = self.parse_type()?;
                                self.expect_greater("比较仿函数后面缺少 '>'")?;
                            }
                        }
                    }
                }
                self.expect_greater("priority_queue 后面缺少 '>'")?;
                Type::PriorityQueue(Box::new(elem_type), is_min_heap)
            }
            TokenKind::Identifier(name) if Self::resolve_builtin_type_alias(name).is_some() => {
                let ty = Self::resolve_builtin_type_alias(name).unwrap();
                self.advance();
                ty
            }
            TokenKind::Identifier(name) if self.active_template_params.contains(name) => {
                let name = name.clone();
                self.advance();
                Type::TemplateParam(name)
            }
            TokenKind::KwStruct => {
                self.advance();
                if let TokenKind::Identifier(name) = self.peek_kind() {
                    let name = name.clone();
                    self.advance();
                    Type::Struct(name)
                } else {
                    return Err(Diagnostic::error("struct 后面缺少类型名称", self.peek().span));
                }
            }
            TokenKind::Identifier(name) if self.extension_types.contains(&name.as_str()) => {
                let name = name.clone();
                self.advance();
                Type::Struct(name)
            }
            TokenKind::Identifier(name) if self.known_structs.contains(name) => {
                let name = name.clone();
                self.advance();
                Type::Struct(name)
            }
            TokenKind::Identifier(name) => {
                return Err(Diagnostic::error(
                    format!(
                        "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持类型 '{}'，已触发云端降级",
                        name
                    ),
                    self.peek().span,
                ));
            }
            _ => {
                return Err(Diagnostic::error("期望类型名称", self.peek().span));
            }
        };

        if self.check(&TokenKind::ColonColon) {
            return Err(Diagnostic::error(
                "[FALLBACK: UNSUPPORTED_SYNTAX] 端侧引擎暂不支持嵌套类型限定符（如 ::iterator / ::size_type），已触发云端降级",
                self.peek().span,
            ));
        }

        // 处理修饰符：指针 * 或引用 &
        let mut final_type = base_type;
        while self.check(&TokenKind::Star) || self.check(&TokenKind::Amp) {
            if self.match_token(&TokenKind::Star) {
                final_type = Type::Pointer(Box::new(final_type));
            } else if self.match_token(&TokenKind::Amp) {
                final_type = Type::Reference(Box::new(final_type));
            }
        }

        Ok(final_type)
    }

    fn parse_struct_def(&mut self) -> Result<StructDef, Diagnostic> {
        let start_span = self.expect(&TokenKind::KwStruct, "期望 'struct'")?.span;
        let name_tok = match self.peek_kind() {
            TokenKind::Identifier(name) => {
                let name = name.clone();
                self.advance();
                name
            }
            _ => return Err(Diagnostic::error("期望结构体名称", self.peek().span)),
        };

        // 提前登记自身类型名，使结构体内部成员函数参数（如 const Edge& rhs）能识别自身类型
        if !self.known_structs.contains(&name_tok) {
            self.known_structs.push(name_tok.clone());
        }

        self.expect(&TokenKind::OpenBrace, "结构体名称后缺少 '{'")?;
        let mut fields = Vec::new();
        let mut methods = Vec::new();

        while !self.check(&TokenKind::CloseBrace) && !self.check(&TokenKind::Eof) {
            if self.match_token(&TokenKind::Semicolon) {
                continue;
            }

            let member_type = self.parse_type()?;
            let (first_name, first_span) = match self.peek_kind() {
                TokenKind::Identifier(n) => {
                    let n = n.clone();
                    let tok = self.advance();
                    (n, tok.span)
                }
                _ => return Err(Diagnostic::error("期望字段或成员函数名称", self.peek().span)),
            };

            if first_name == "operator" {
                let op_str = match self.peek_kind() {
                    TokenKind::Less => Some("<"),
                    TokenKind::Greater => Some(">"),
                    TokenKind::LessEqual => Some("<="),
                    TokenKind::GreaterEqual => Some(">="),
                    TokenKind::EqualEqual => Some("=="),
                    TokenKind::ExclaimEqual => Some("!="),
                    _ => None,
                };
                if let Some(op) = op_str {
                    self.advance();
                    let method = self.parse_struct_method(member_type, format!("operator{}", op), first_span)?;
                    methods.push(method);
                    continue;
                }
                return Err(Diagnostic::error(
                    "暂不支持重载该运算符，结构体目前支持比较运算符 (<, >, <=, >=, ==, !=)",
                    self.peek().span,
                ));
            } else if self.check(&TokenKind::OpenParen) {
                let method = self.parse_struct_method(member_type, first_name, first_span)?;
                methods.push(method);
                continue;
            }

            let mut field_name = first_name;
            loop {
                // 支持字段是定长数组：int arr[10]; 或多维数组 int arr[10][20];
                let mut dims = Vec::new();
                while self.match_token(&TokenKind::OpenBracket) {
                    if self.match_token(&TokenKind::CloseBracket) {
                        dims.push(0);
                    } else {
                        let expr = self.parse_expr()?;
                        self.expect(&TokenKind::CloseBracket, "缺少 ']'")?;
                        if let Some(val) = self.eval_const_expr(&expr) {
                            if val <= 0 {
                                return Err(Diagnostic::error("结构体数组字段大小必须大于 0", expr.span()));
                            }
                            dims.push(val as usize);
                        } else {
                            return Err(Diagnostic::error("结构体数组字段必须是常数大小", expr.span()));
                        }
                    }
                }
                let mut full_type = member_type.clone();
                for &sz in dims.iter().rev() {
                    full_type = Type::Array(Box::new(full_type), sz);
                }

                fields.push((field_name, full_type));

                if self.match_token(&TokenKind::Comma) {
                    field_name = match self.peek_kind() {
                        TokenKind::Identifier(n) => {
                            let n = n.clone();
                            self.advance();
                            n
                        }
                        _ => return Err(Diagnostic::error("期望字段名称", self.peek().span)),
                    };
                    continue;
                } else {
                    break;
                }
            }
            self.expect(&TokenKind::Semicolon, "字段声明后缺少分号 ';'")?;
        }

        let end_span = self.expect(&TokenKind::CloseBrace, "结构体末尾缺少 '}'")?.span;
        self.expect(&TokenKind::Semicolon, "结构体声明末尾缺少分号 ';'")?;

        Ok(StructDef {
            name: name_tok,
            fields,
            methods,
            span: start_span.merge(&end_span),
        })
    }

    /// 解析结构体成员函数或运算符重载函数（含可选尾部 const）。
    fn parse_struct_method(
        &mut self,
        return_type: Type,
        name: String,
        name_span: Span,
    ) -> Result<Function, Diagnostic> {
        self.expect(&TokenKind::OpenParen, "成员函数名称后缺少 '('")?;
        let mut params = Vec::new();
        if !self.check(&TokenKind::CloseParen) {
            if self.check(&TokenKind::KwVoid)
                && self.peek_next().map(|t| &t.kind) == Some(&TokenKind::CloseParen)
            {
                self.advance();
            } else {
                loop {
                    let param_type = self.parse_type()?;
                    let (param_name, p_span) = match self.peek_kind() {
                        TokenKind::Identifier(n) => {
                            let n = n.clone();
                            let tok = self.advance();
                            (n, tok.span)
                        }
                        _ => ("".to_string(), self.peek().span),
                    };
                    params.push(Param {
                        param_type,
                        name: param_name,
                        span: p_span,
                    });

                    if self.match_token(&TokenKind::Comma) {
                        continue;
                    } else {
                        break;
                    }
                }
            }
        }
        let close_paren = self.expect(&TokenKind::CloseParen, "成员函数参数列表缺少 ')'")?;
        self.match_token(&TokenKind::KwConst);

        if self.match_token(&TokenKind::Semicolon) {
            Ok(Function {
                name,
                return_type,
                params,
                body: None,
                span: name_span.merge(&close_paren.span),
            })
        } else if self.check(&TokenKind::OpenBrace) {
            let body_stmts = self.parse_block()?;
            let end_span = body_stmts.span();
            let body = match body_stmts {
                Stmt::Block(stmts, _) => stmts,
                _ => vec![body_stmts],
            };
            Ok(Function {
                name,
                return_type,
                params,
                body: Some(body),
                span: name_span.merge(&end_span),
            })
        } else {
            Err(Diagnostic::error("成员函数参数列表后缺少 '{' 或分号 ';'", self.peek().span))
        }
    }

    fn parse_template_function(&mut self) -> Result<TemplateFunction, Diagnostic> {
        let start_span = self.expect(&TokenKind::KwTemplate, "期望 'template'")?.span;
        self.expect(&TokenKind::Less, "template 关键字后缺少 '<'")?;
        let mut template_params = Vec::new();
        while !self.check(&TokenKind::Greater) && !self.check(&TokenKind::Eof) {
            if self.match_token(&TokenKind::KwTypename) || self.match_token(&TokenKind::KwClass) {
                let p_name = match self.peek_kind() {
                    TokenKind::Identifier(n) => {
                        let n = n.clone();
                        self.advance();
                        n
                    }
                    _ => return Err(Diagnostic::error("期望模板类型形参名称（如 'T'）", self.peek().span)),
                };
                template_params.push(p_name);
            } else {
                return Err(Diagnostic::error("期望 'typename' 或 'class'", self.peek().span));
            }
            if !self.match_token(&TokenKind::Comma) {
                break;
            }
        }
        self.expect(&TokenKind::Greater, "模板参数列表缺少闭合 '>'")?;

        self.active_template_params = template_params.clone();
        let res = self.parse_function_or_global();
        self.active_template_params.clear();

        match res? {
            TopLevelItem::Function(f) => Ok(TemplateFunction {
                name: f.name,
                template_params,
                return_type: f.return_type,
                params: f.params,
                body: f.body,
                span: start_span.merge(&f.span),
            }),
            TopLevelItem::Globals(_) => Err(Diagnostic::error("模板目前仅支持修饰函数声明或定义", start_span)),
        }
    }

    fn parse_function_or_global(&mut self) -> Result<TopLevelItem, Diagnostic> {
        let base_type = self.parse_type()?;
        let name_tok = match self.peek_kind() {
            TokenKind::Identifier(n) => {
                let n = n.clone();
                let tok = self.advance();
                (n, tok.span)
            }
            _ => return Err(Diagnostic::error("类型后面缺少变量或函数名称", self.peek().span)),
        };

        // 如果后面紧跟 '('，则是函数声明或定义
        if self.match_token(&TokenKind::OpenParen) {
            let mut params = Vec::new();
            if !self.check(&TokenKind::CloseParen) {
                loop {
                    let param_type = self.parse_type()?;
                    let (param_name, p_span) = match self.peek_kind() {
                        TokenKind::Identifier(n) => {
                            let n = n.clone();
                            let tok = self.advance();
                            (n, tok.span)
                        }
                        _ => ("".to_string(), self.peek().span), // 允许无名参数
                    };
                    params.push(Param {
                        param_type,
                        name: param_name,
                        span: p_span,
                    });

                    if self.match_token(&TokenKind::Comma) {
                        continue;
                    } else {
                        break;
                    }
                }
            }
            let close_paren = self.expect(&TokenKind::CloseParen, "参数列表缺少 ')'")?;

            // 函数体或前置声明
            if self.match_token(&TokenKind::Semicolon) {
                // 函数前置声明
                return Ok(TopLevelItem::Function(Function {
                    name: name_tok.0,
                    return_type: base_type,
                    params,
                    body: None,
                    span: name_tok.1.merge(&close_paren.span),
                }));
            } else if self.check(&TokenKind::OpenBrace) {
                let body_stmts = self.parse_block()?;
                let end_span = body_stmts.span();
                let body = match body_stmts {
                    Stmt::Block(stmts, _) => stmts,
                    _ => vec![body_stmts],
                };
                return Ok(TopLevelItem::Function(Function {
                    name: name_tok.0,
                    return_type: base_type,
                    params,
                    body: Some(body),
                    span: name_tok.1.merge(&end_span),
                }));
            } else {
                return Err(Diagnostic::error("函数参数列表后缺少 '{' 或分号 ';'", self.peek().span));
            }
        }

        // 否则是全局变量声明
        let mut decls = Vec::new();
        let mut cur_name = name_tok.0;
        let mut cur_span = name_tok.1;

        loop {
            // 处理数组定长下标 int a[10][20]; 或自动推导长度 int a[] = { ... };
            let mut dims = Vec::new();
            while self.match_token(&TokenKind::OpenBracket) {
                if self.match_token(&TokenKind::CloseBracket) {
                    dims.push(0);
                } else {
                    let expr = self.parse_expr()?;
                    self.expect(&TokenKind::CloseBracket, "缺少 ']'")?;
                    if let Some(val) = self.eval_const_expr(&expr) {
                        if val <= 0 {
                            return Err(Diagnostic::error("全局数组维度大小必须大于 0", expr.span()));
                        }
                        dims.push(val as usize);
                    } else {
                        return Err(Diagnostic::error("全局数组维度必须是编译期常量", expr.span()));
                    }
                }
            }
            let mut cur_type = base_type.clone();
            for &sz in dims.iter().rev() {
                cur_type = Type::Array(Box::new(cur_type), sz);
            }

            let init = if self.match_token(&TokenKind::Equal) {
                Some(self.parse_assignment()?)
            } else {
                None
            };

            if let Some(ref init_expr) = init {
                if let Some(val) = self.eval_const_expr(init_expr) {
                    self.const_values.insert(cur_name.clone(), val);
                }
            }
            self.var_types.insert(cur_name.clone(), cur_type.clone());

            decls.push(VarDecl {
                var_type: cur_type.clone(),
                name: cur_name,
                init,
                span: cur_span,
            });

            if self.match_token(&TokenKind::Comma) {
                cur_type = base_type.clone();
                match self.peek_kind() {
                    TokenKind::Identifier(n) => {
                        cur_name = n.clone();
                        cur_span = self.advance().span;
                    }
                    _ => return Err(Diagnostic::error("逗号后缺少变量名", self.peek().span)),
                }
            } else {
                break;
            }
        }

        self.expect(&TokenKind::Semicolon, "全局变量声明后缺少分号 ';'")?;
        Ok(TopLevelItem::Globals(Stmt::VarDecls(decls)))
    }

    pub fn parse_stmt(&mut self) -> Result<Stmt, Diagnostic> {
        if self.match_token(&TokenKind::Semicolon) {
            return Ok(Stmt::Empty(self.peek().span));
        }

        if self.check(&TokenKind::OpenBrace) {
            return self.parse_block();
        }

        if self.match_token(&TokenKind::KwIf) {
            let if_span = self.peek().span;
            self.expect(&TokenKind::OpenParen, "if 条件前缺少 '('")?;
            let cond = self.parse_expr()?;
            self.expect(&TokenKind::CloseParen, "if 条件后缺少 ')'")?;
            let then_branch = Box::new(self.parse_stmt()?);
            let else_branch = if self.match_token(&TokenKind::KwElse) {
                Some(Box::new(self.parse_stmt()?))
            } else {
                None
            };
            let end_span = else_branch.as_ref().map(|b| b.span()).unwrap_or(then_branch.span());
            return Ok(Stmt::If {
                cond,
                then_branch,
                else_branch,
                span: if_span.merge(&end_span),
            });
        }

        if matches!(self.peek_kind(), TokenKind::KwDo) {
            let do_span = self.peek().span;
            self.advance();
            let body = Box::new(self.parse_stmt()?);
            self.expect(&TokenKind::KwWhile, "do 语句后缺少 'while'")?;
            self.expect(&TokenKind::OpenParen, "do-while 条件前缺少 '('")?;
            let cond = self.parse_expr()?;
            self.expect(&TokenKind::CloseParen, "do-while 条件后缺少 ')'")?;
            let semi_tok = self.expect(&TokenKind::Semicolon, "do-while 语句末尾缺少分号 ';'")?;
            return Ok(Stmt::DoWhile {
                body,
                cond,
                span: do_span.merge(&semi_tok.span),
            });
        }

        if self.match_token(&TokenKind::KwWhile) {
            let while_span = self.peek().span;
            self.expect(&TokenKind::OpenParen, "while 条件前缺少 '('")?;
            let cond = self.parse_expr()?;
            self.expect(&TokenKind::CloseParen, "while 条件后缺少 ')'")?;
            let body = Box::new(self.parse_stmt()?);
            let end_span = body.span();
            return Ok(Stmt::While {
                cond,
                body,
                span: while_span.merge(&end_span),
            });
        }

        if self.match_token(&TokenKind::KwFor) {
            let for_span = self.peek().span;
            self.expect(&TokenKind::OpenParen, "for 循环前缺少 '('")?;

            if self.is_range_for_ahead() {
                let is_const = self.match_token(&TokenKind::KwConst);
                let mut var_type = self.parse_type()?;
                let mut is_ref = false;
                if let Type::Reference(inner) = var_type {
                    is_ref = true;
                    var_type = *inner;
                } else if self.match_token(&TokenKind::Amp) {
                    is_ref = true;
                }

                let var_name = match self.peek_kind() {
                    TokenKind::Identifier(n) => {
                        let name = n.clone();
                        self.advance();
                        name
                    }
                    _ => return Err(Diagnostic::error("范围 for 循环缺少变量名", self.peek().span)),
                };

                self.expect(&TokenKind::Colon, "范围 for 循环变量名后缺少冒号 ':'")?;
                let range_expr = self.parse_expr()?;
                self.expect(&TokenKind::CloseParen, "for 循环缺少 ')'")?;

                let body = Box::new(self.parse_stmt()?);
                let end_span = body.span();
                return Ok(Stmt::RangeFor {
                    var_type,
                    var_name,
                    is_ref,
                    is_const,
                    range_expr,
                    body,
                    span: for_span.merge(&end_span),
                });
            }

            // init statement: can be var decl or expr or empty
            let init = if self.match_token(&TokenKind::Semicolon) {
                None
            } else if self.is_type_ahead() {
                Some(Box::new(self.parse_var_decl_stmt()?))
            } else if let Some(diag) = self.check_unsupported_decl_ahead() {
                return Err(diag);
            } else {
                let e = self.parse_expr()?;
                if let Some(diag) = self.check_unsupported_type_decl_after_expr(&e) {
                    return Err(diag);
                }
                self.expect(&TokenKind::Semicolon, "for 初始化后缺少 ';'")?;
                Some(Box::new(Stmt::Expr(e)))
            };

            // cond
            let cond = if self.check(&TokenKind::Semicolon) {
                None
            } else {
                Some(self.parse_expr()?)
            };
            self.expect(&TokenKind::Semicolon, "for 条件后缺少 ';'")?;

            // step
            let step = if self.check(&TokenKind::CloseParen) {
                None
            } else {
                Some(self.parse_expr()?)
            };
            self.expect(&TokenKind::CloseParen, "for 循环缺少 ')'")?;

            let body = Box::new(self.parse_stmt()?);
            let end_span = body.span();
            return Ok(Stmt::For {
                init,
                cond,
                step,
                body,
                span: for_span.merge(&end_span),
            });
        }

        if self.match_token(&TokenKind::KwReturn) {
            let ret_span = self.peek().span;
            let expr = if self.check(&TokenKind::Semicolon) {
                None
            } else {
                Some(self.parse_expr()?)
            };
            let semi = self.expect(&TokenKind::Semicolon, "return 语句末尾缺少 ';'")?;
            return Ok(Stmt::Return(expr, ret_span.merge(&semi.span)));
        }

        if self.match_token(&TokenKind::KwBreak) {
            let span = self.peek().span;
            self.expect(&TokenKind::Semicolon, "break 语句末尾缺少 ';'")?;
            return Ok(Stmt::Break(span));
        }

        if self.match_token(&TokenKind::KwContinue) {
            let span = self.peek().span;
            self.expect(&TokenKind::Semicolon, "continue 语句末尾缺少 ';'")?;
            return Ok(Stmt::Continue(span));
        }

        // 变量声明
        if self.is_type_ahead() {
            return self.parse_var_decl_stmt();
        }
        if let Some(diag) = self.check_unsupported_decl_ahead() {
            return Err(diag);
        }

        // 表达式语句
        let expr = self.parse_expr()?;
        if let Some(diag) = self.check_unsupported_type_decl_after_expr(&expr) {
            return Err(diag);
        }
        self.expect(&TokenKind::Semicolon, "表达式语句末尾缺少分号 ';'")?;
        Ok(Stmt::Expr(expr))
    }

    fn parse_block(&mut self) -> Result<Stmt, Diagnostic> {
        let open_brace = self.expect(&TokenKind::OpenBrace, "代码块缺少 '{'")?;
        let mut stmts = Vec::new();
        while !self.check(&TokenKind::CloseBrace) && !self.check(&TokenKind::Eof) {
            stmts.push(self.parse_stmt()?);
        }
        let close_brace = self.expect(&TokenKind::CloseBrace, "代码块未闭合，缺少 '}'")?;
        Ok(Stmt::Block(stmts, open_brace.span.merge(&close_brace.span)))
    }

    fn parse_var_decl_stmt(&mut self) -> Result<Stmt, Diagnostic> {
        let base_type = self.parse_type()?;
        let mut decls = Vec::new();

        loop {
            let mut cur_type = base_type.clone();
            // 允许每项前有指针或引用修饰：int *a, &b, c;
            while self.check(&TokenKind::Star) || self.check(&TokenKind::Amp) {
                if self.match_token(&TokenKind::Star) {
                    cur_type = Type::Pointer(Box::new(cur_type));
                } else if self.match_token(&TokenKind::Amp) {
                    cur_type = Type::Reference(Box::new(cur_type));
                }
            }

            let (name, span) = match self.peek_kind() {
                TokenKind::Identifier(n) => {
                    let n = n.clone();
                    let tok = self.advance();
                    (n, tok.span)
                }
                _ => return Err(Diagnostic::error("期望变量名称", self.peek().span)),
            };

            // 处理定长数组 int a[10][20]; 或自动推导长度 int a[] = { ... };
            let mut dims = Vec::new();
            while self.match_token(&TokenKind::OpenBracket) {
                if self.match_token(&TokenKind::CloseBracket) {
                    dims.push(0);
                } else {
                    let expr = self.parse_expr()?;
                    self.expect(&TokenKind::CloseBracket, "缺少 ']'")?;
                    if let Some(val) = self.eval_const_expr(&expr) {
                        if val <= 0 {
                            return Err(Diagnostic::error("数组长度必须大于 0", expr.span()));
                        }
                        dims.push(val as usize);
                    } else {
                        return Err(Diagnostic::error("数组长度必须是常数表达式", expr.span()));
                    }
                }
            }
            let mut cur_type = base_type.clone();
            for &sz in dims.iter().rev() {
                cur_type = Type::Array(Box::new(cur_type), sz);
            }

            let init = if self.match_token(&TokenKind::Equal) {
                Some(self.parse_assignment()?)
            } else if self.match_token(&TokenKind::OpenParen) {
                let mut args = Vec::new();
                if !self.check(&TokenKind::CloseParen) {
                    loop {
                        args.push(self.parse_assignment()?);
                        if self.match_token(&TokenKind::Comma) {
                            continue;
                        } else {
                            break;
                        }
                    }
                }
                let close = self.expect(&TokenKind::CloseParen, "变量构造初始化缺少 ')'")?;
                if args.is_empty() {
                    None
                } else {
                    Some(Expr::Call {
                        callee: name.clone(),
                        args,
                        span: span.merge(&close.span),
                    })
                }
            } else {
                None
            };

            if let Some(ref init_expr) = init {
                if let Some(val) = self.eval_const_expr(init_expr) {
                    self.const_values.insert(name.clone(), val);
                }
            }
            self.var_types.insert(name.clone(), cur_type.clone());

            decls.push(VarDecl {
                var_type: cur_type,
                name,
                init,
                span,
            });

            if self.match_token(&TokenKind::Comma) {
                continue;
            } else {
                break;
            }
        }

        self.expect(&TokenKind::Semicolon, "变量声明末尾缺少分号 ';'")?;
        Ok(Stmt::VarDecls(decls))
    }

    pub fn parse_expr(&mut self) -> Result<Expr, Diagnostic> {
        self.parse_comma()
    }

    // 逗号运算符 (expr , expr)
    pub fn parse_comma(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_assignment()?;
        while self.match_token(&TokenKind::Comma) {
            let right = self.parse_assignment()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::Comma,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 赋值运算 (=, +=, -=, *=, /=, %=)
    pub fn parse_assignment(&mut self) -> Result<Expr, Diagnostic> {
        let left = self.parse_ternary()?;

        let op = match self.peek_kind() {
            TokenKind::Equal => Some(BinaryOp::Assign),
            TokenKind::PlusEqual => Some(BinaryOp::AddAssign),
            TokenKind::MinusEqual => Some(BinaryOp::SubAssign),
            TokenKind::StarEqual => Some(BinaryOp::MulAssign),
            TokenKind::SlashEqual => Some(BinaryOp::DivAssign),
            TokenKind::PercentEqual => Some(BinaryOp::ModAssign),
            TokenKind::ShlEqual => Some(BinaryOp::ShlAssign),
            TokenKind::ShrEqual => Some(BinaryOp::ShrAssign),
            TokenKind::AmpEqual => Some(BinaryOp::BitAndAssign),
            TokenKind::PipeEqual => Some(BinaryOp::BitOrAssign),
            TokenKind::CaretEqual => Some(BinaryOp::BitXorAssign),
            _ => None,
        };

        if let Some(binary_op) = op {
            self.advance();
            let right = self.parse_assignment()?;
            let span = left.span().merge(&right.span());
            Ok(Expr::Binary {
                op: binary_op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            })
        } else {
            Ok(left)
        }
    }

    // 三目运算 cond ? a : b
    fn parse_ternary(&mut self) -> Result<Expr, Diagnostic> {
        let mut expr = self.parse_logical_or()?;

        if self.match_token(&TokenKind::Question) {
            let then_expr = self.parse_expr()?;
            self.expect(&TokenKind::Colon, "三目运算符缺少 ':'")?;
            let else_expr = self.parse_assignment()?;
            let span = expr.span().merge(&else_expr.span());
            expr = Expr::Ternary {
                cond: Box::new(expr),
                then_expr: Box::new(then_expr),
                else_expr: Box::new(else_expr),
                span,
            };
        }

        Ok(expr)
    }

    // 逻辑或 ||
    fn parse_logical_or(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_logical_and()?;
        while self.match_token(&TokenKind::PipePipe) {
            let right = self.parse_logical_and()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::Or,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 逻辑与 &&
    fn parse_logical_and(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_bitwise_or()?;
        while self.match_token(&TokenKind::AmpAmp) {
            let right = self.parse_bitwise_or()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::And,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 按位或 |
    fn parse_bitwise_or(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_bitwise_xor()?;
        while self.match_token(&TokenKind::Pipe) {
            let right = self.parse_bitwise_xor()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::BitOr,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 按位异或 ^
    fn parse_bitwise_xor(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_bitwise_and()?;
        while self.match_token(&TokenKind::Caret) {
            let right = self.parse_bitwise_and()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::BitXor,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 按位与 &
    fn parse_bitwise_and(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_equality()?;
        while self.match_token(&TokenKind::Amp) {
            let right = self.parse_equality()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op: BinaryOp::BitAnd,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 等于比较 ==, !=
    fn parse_equality(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_relational()?;
        while self.check(&TokenKind::EqualEqual) || self.check(&TokenKind::ExclaimEqual) {
            let op = if self.match_token(&TokenKind::EqualEqual) {
                BinaryOp::Eq
            } else {
                self.advance();
                BinaryOp::Ne
            };
            let right = self.parse_relational()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 大小关系比较 <, <=, >, >=
    fn parse_relational(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_shift_and_stream()?;
        while self.check(&TokenKind::Less)
            || self.check(&TokenKind::LessEqual)
            || self.check(&TokenKind::Greater)
            || self.check(&TokenKind::GreaterEqual)
        {
            let op = if self.match_token(&TokenKind::Less) {
                BinaryOp::Lt
            } else if self.match_token(&TokenKind::LessEqual) {
                BinaryOp::Le
            } else if self.match_token(&TokenKind::Greater) {
                BinaryOp::Gt
            } else {
                self.advance();
                BinaryOp::Ge
            };
            let right = self.parse_shift_and_stream()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 位移与流操作符 <<, >>
    fn parse_shift_and_stream(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_additive()?;
        while self.check(&TokenKind::Shl) || self.check(&TokenKind::Shr) {
            let op = if self.match_token(&TokenKind::Shl) {
                BinaryOp::StreamOut // << 也作输出流
            } else {
                self.advance();
                BinaryOp::StreamIn  // >> 也作输入流
            };
            let right = self.parse_additive()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 加减法 +, -
    fn parse_additive(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_multiplicative()?;
        while self.check(&TokenKind::Plus) || self.check(&TokenKind::Minus) {
            let op = if self.match_token(&TokenKind::Plus) {
                BinaryOp::Add
            } else {
                self.advance();
                BinaryOp::Sub
            };
            let right = self.parse_multiplicative()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 乘除模 *, /, %
    fn parse_multiplicative(&mut self) -> Result<Expr, Diagnostic> {
        let mut left = self.parse_unary()?;
        while self.check(&TokenKind::Star) || self.check(&TokenKind::Slash) || self.check(&TokenKind::Percent) {
            let op = if self.match_token(&TokenKind::Star) {
                BinaryOp::Mul
            } else if self.match_token(&TokenKind::Slash) {
                BinaryOp::Div
            } else {
                self.advance();
                BinaryOp::Mod
            };
            let right = self.parse_unary()?;
            let span = left.span().merge(&right.span());
            left = Expr::Binary {
                op,
                left: Box::new(left),
                right: Box::new(right),
                span,
            };
        }
        Ok(left)
    }

    // 前缀一元运算 (-, !, ~, ++x, --x, *p, &x)
    fn parse_unary(&mut self) -> Result<Expr, Diagnostic> {
        let tok = self.peek().clone();
        match tok.kind {
            TokenKind::Minus => {
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::Neg,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::Exclaim => {
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::Not,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::Tilde => {
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::BitNot,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::PlusPlus => {
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::PreInc,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::MinusMinus => {
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::PreDec,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::Star => {
                // 解引用 *p
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::Deref,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::Amp => {
                // 取地址 &x
                self.advance();
                let operand = self.parse_unary()?;
                let span = tok.span.merge(&operand.span());
                Ok(Expr::Unary {
                    op: UnaryOp::AddrOf,
                    operand: Box::new(operand),
                    span,
                })
            }
            TokenKind::KwSizeof => {
                self.advance();
                let has_paren = self.match_token(&TokenKind::OpenParen);
                let size_bytes: i64 = if self.is_type_ahead() {
                    let ty = self.parse_type()?;
                    self.type_size_in_bytes(&ty)
                } else {
                    let expr = self.parse_unary()?;
                    if let Expr::Variable(ref name, _) = expr {
                        if let Some(ty) = self.var_types.get(name) {
                            self.type_size_in_bytes(ty)
                        } else {
                            4
                        }
                    } else {
                        4
                    }
                };
                if has_paren {
                    self.expect(&TokenKind::CloseParen, "sizeof 缺少右括号 ')'")?;
                }
                let span = tok.span.merge(&self.previous().span);
                Ok(Expr::Literal(Literal::Int(size_bytes), span))
            }
            _ => self.parse_postfix(),
        }
    }

    // 后缀运算 (x++, x--, f(...), a[...], s.m, p->m)
    fn parse_postfix(&mut self) -> Result<Expr, Diagnostic> {
        let mut expr = self.parse_primary()?;

        loop {
            if self.match_token(&TokenKind::PlusPlus) {
                let span = expr.span();
                expr = Expr::Unary {
                    op: UnaryOp::PostInc,
                    operand: Box::new(expr),
                    span,
                };
            } else if self.match_token(&TokenKind::MinusMinus) {
                let span = expr.span();
                expr = Expr::Unary {
                    op: UnaryOp::PostDec,
                    operand: Box::new(expr),
                    span,
                };
            } else if matches!(expr, Expr::Variable(..)) && self.check(&TokenKind::Less) && self.is_template_call_ahead() {
                self.advance(); // consume '<'
                let _ = self.parse_type()?;
                self.expect(&TokenKind::Greater, "模板调用缺少 '>'")?;
            } else if self.match_token(&TokenKind::OpenParen) {
                // 函数调用
                let mut args = Vec::new();
                if !self.check(&TokenKind::CloseParen) {
                    loop {
                        args.push(self.parse_assignment()?);
                        if self.match_token(&TokenKind::Comma) {
                            continue;
                        } else {
                            break;
                        }
                    }
                }
                let close = self.expect(&TokenKind::CloseParen, "调用缺少 ')'")?;
                let callee_name = match &expr {
                    Expr::Variable(n, _) => n.clone(),
                    _ => "anonymous".to_string(),
                };
                let span = expr.span().merge(&close.span);
                expr = Expr::Call {
                    callee: callee_name,
                    args,
                    span,
                };
            } else if self.match_token(&TokenKind::OpenBracket) {
                // 数组下标 a[i]
                let index = self.parse_expr()?;
                let close = self.expect(&TokenKind::CloseBracket, "缺少 ']'")?;
                let span = expr.span().merge(&close.span);
                expr = Expr::Index {
                    array: Box::new(expr),
                    index: Box::new(index),
                    span,
                };
            } else if self.match_token(&TokenKind::Dot) || self.match_token(&TokenKind::Arrow) {
                let is_arrow = matches!(self.previous().kind, TokenKind::Arrow);
                // 成员访问 s.x 或方法调用 s.find(...)
                let (member, m_span) = match self.peek_kind() {
                    TokenKind::Identifier(n) => {
                        let n = n.clone();
                        let tok = self.advance();
                        (n, tok.span)
                    }
                    _ => return Err(Diagnostic::error("期望成员名称或方法名称", self.peek().span)),
                };
                let span = expr.span().merge(&m_span);

                // 检查是否紧随函数调用参数括号 '('
                if self.match_token(&TokenKind::OpenParen) {
                    let mut args = Vec::new();
                    if !self.check(&TokenKind::CloseParen) {
                        loop {
                            args.push(self.parse_assignment()?);
                            if self.match_token(&TokenKind::Comma) {
                                continue;
                            } else {
                                break;
                            }
                        }
                    }
                    let close = self.expect(&TokenKind::CloseParen, "方法调用缺少 ')'")?;
                    let total_span = span.merge(&close.span);
                    expr = Expr::MethodCall {
                        object: Box::new(expr),
                        method: member,
                        args,
                        is_arrow,
                        span: total_span,
                    };
                } else {
                    expr = Expr::Member {
                        object: Box::new(expr),
                        member,
                        is_arrow,
                        span,
                    };
                }
            } else {
                break;
            }
        }

        Ok(expr)
    }

    // 基本原子表达式 (字面量, 变量, 括号表达式)
    fn parse_primary(&mut self) -> Result<Expr, Diagnostic> {
        let tok = self.peek().clone();
        match tok.kind {
            TokenKind::IntLiteral(val) => {
                self.advance();
                Ok(Expr::Literal(Literal::Int(val), tok.span))
            }
            TokenKind::LongLongLiteral(val) => {
                let tok = self.advance();
                Ok(Expr::Literal(Literal::LongLong(val), tok.span))
            }
            TokenKind::FloatLiteral(val) => {
                self.advance();
                Ok(Expr::Literal(Literal::Float(val), tok.span))
            }
            TokenKind::CharLiteral(val) => {
                self.advance();
                Ok(Expr::Literal(Literal::Char(val), tok.span))
            }
            TokenKind::StringLiteral(val) => {
                self.advance();
                Ok(Expr::Literal(Literal::String(val), tok.span))
            }
            TokenKind::KwTrue => {
                self.advance();
                Ok(Expr::Literal(Literal::Bool(true), tok.span))
            }
            TokenKind::KwFalse => {
                self.advance();
                Ok(Expr::Literal(Literal::Bool(false), tok.span))
            }
            TokenKind::KwChar
            | TokenKind::KwInt
            | TokenKind::KwUnsigned
            | TokenKind::KwLong
            | TokenKind::KwFloat
            | TokenKind::KwDouble
            | TokenKind::KwBool => {
                let start_tok = self.advance();
                if self.match_token(&TokenKind::OpenParen) {
                    let target_type = match start_tok.kind {
                        TokenKind::KwChar => Type::Char,
                        TokenKind::KwInt => Type::Int,
                        TokenKind::KwUnsigned => {
                            if self.match_token(&TokenKind::KwInt) {
                                Type::UInt
                            } else if self.match_token(&TokenKind::KwLong) {
                                Type::ULongLong
                            } else {
                                Type::UInt
                            }
                        }
                        TokenKind::KwLong => Type::LongLong,
                        TokenKind::KwFloat => Type::Float,
                        TokenKind::KwDouble => Type::Double,
                        TokenKind::KwBool => Type::Bool,
                        _ => Type::Int,
                    };
                    let inner = self.parse_expr()?;
                    let close = self.expect(&TokenKind::CloseParen, "函数风格类型转换缺少 ')'")?;
                    return Ok(Expr::Cast {
                        target_type,
                        expr: Box::new(inner),
                        span: start_tok.span.merge(&close.span),
                    });
                }
                Err(Diagnostic::error("意外的类型关键字", start_tok.span))
            }
            TokenKind::KwString => {
                let start_tok = self.advance();
                if self.match_token(&TokenKind::ColonColon) {
                    if let TokenKind::Identifier(id) = self.peek_kind() {
                        if id == "npos" {
                            let npos_tok = self.advance();
                            return Ok(Expr::Literal(Literal::Int(-1), start_tok.span.merge(&npos_tok.span)));
                        }
                    }
                }
                if self.match_token(&TokenKind::OpenParen) {
                    let inner = self.parse_expr()?;
                    let close = self.expect(&TokenKind::CloseParen, "string 类型转换缺少 ')'")?;
                    return Ok(Expr::Cast {
                        target_type: Type::String,
                        expr: Box::new(inner),
                        span: start_tok.span.merge(&close.span),
                    });
                }
                Err(Diagnostic::error("未期望的 'string' 关键字使用", start_tok.span))
            }
            TokenKind::KwVector => {
                let start_tok = self.advance();
                self.expect(&TokenKind::Less, "vector 后面缺少 '<'")?;
                let elem_type = self.parse_type()?;
                self.expect_greater("vector 后面缺少 '>'")?;
                self.expect(&TokenKind::OpenParen, "vector 构造表达式缺少 '('")?;
                let mut args = Vec::new();
                if !self.check(&TokenKind::CloseParen) {
                    loop {
                        args.push(self.parse_assignment()?);
                        if !self.match_token(&TokenKind::Comma) {
                            break;
                        }
                    }
                }
                let close = self.expect(&TokenKind::CloseParen, "vector 构造表达式缺少 ')'")?;
                Ok(Expr::VectorCtor {
                    elem_type,
                    args,
                    span: start_tok.span.merge(&close.span),
                })
            }
            TokenKind::Identifier(name) => {
                if let Some(target_type) = Self::resolve_builtin_type_alias(&name) {
                    if matches!(self.peek_next().map(|t| &t.kind), Some(TokenKind::OpenParen)) {
                        let start_tok = self.advance();
                        self.advance(); // '('
                        let inner = self.parse_expr()?;
                        let close = self.expect(&TokenKind::CloseParen, "函数风格类型转换缺少 ')'")?;
                        return Ok(Expr::Cast {
                            target_type,
                            expr: Box::new(inner),
                            span: start_tok.span.merge(&close.span),
                        });
                    }
                }
                self.advance();
                let mut full_name = name;
                let mut span = tok.span;
                while self.match_token(&TokenKind::ColonColon) {
                    match self.peek_kind().clone() {
                        TokenKind::Identifier(sub) => {
                            let sub_tok = self.advance();
                            full_name.push_str("::");
                            full_name.push_str(&sub);
                            span = span.merge(&sub_tok.span);
                        }
                        _ => {
                            return Err(Diagnostic::error(
                                "作用域运算符 '::' 后期望标识符",
                                self.peek().span,
                            ));
                        }
                    }
                }
                if full_name == "RAND_MAX" {
                    return Ok(Expr::Literal(Literal::Int(32767), span));
                }
                if full_name == "npos" {
                    return Ok(Expr::Literal(Literal::Int(-1), span));
                }
                if full_name == "PI" || full_name == "M_PI" {
                    return Ok(Expr::Literal(Literal::Float(std::f64::consts::PI), span));
                }
                Ok(Expr::Variable(full_name, span))
            }
            TokenKind::OpenParen => {
                self.advance();
                // 检查是否为强制类型转换 (int)x 或 (double)x
                if self.is_c_style_cast_ahead() {
                    let target_type = self.parse_type()?;
                    self.expect(&TokenKind::CloseParen, "类型转换缺少 ')'")?;
                    let operand = self.parse_unary()?;
                    let span = tok.span.merge(&operand.span());
                    return Ok(Expr::Cast {
                        target_type,
                        expr: Box::new(operand),
                        span,
                    });
                }
                let inner = self.parse_expr()?;
                self.expect(&TokenKind::CloseParen, "括号表达式未闭合，缺少 ')'")?;
                Ok(inner)
            }
            TokenKind::OpenBrace => {
                let start_tok = self.advance();
                let mut list = Vec::new();
                if !self.check(&TokenKind::CloseBrace) {
                    loop {
                        list.push(self.parse_assignment()?);
                        if self.match_token(&TokenKind::Comma) {
                            if self.check(&TokenKind::CloseBrace) {
                                break;
                            }
                            continue;
                        } else {
                            break;
                        }
                    }
                }
                let close = self.expect(&TokenKind::CloseBrace, "初始化列表未闭合，缺少 '}'")?;
                Ok(Expr::InitList(list, start_tok.span.merge(&close.span)))
            }
            _ => Err(Diagnostic::error(
                format!("意外的标记: {:?}", tok.kind),
                tok.span,
            )),
        }
    }
}

enum TopLevelItem {
    Function(Function),
    Globals(Stmt),
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lexer::Lexer;

    #[test]
    fn test_parse_recursive_fib() {
        let code = r#"
            int fib(int n) {
                if (n <= 1) return n;
                return fib(n - 1) + fib(n - 2);
            }
            int main() {
                int ans = fib(10);
                cout << ans << endl;
            }
        "#;
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        let mut parser = Parser::new(tokens);
        let program = parser.parse_program().unwrap();
        assert_eq!(program.functions.len(), 2);
        assert_eq!(program.functions[0].name, "fib");
        assert_eq!(program.functions[1].name, "main");
    }

    #[test]
    fn test_parse_struct_and_pointer() {
        let code = r#"
            struct Node {
                int val;
                int next;
            };
            int main() {
                struct Node a;
                a.val = 42;
            }
        "#;
        let mut lexer = Lexer::new(code);
        let tokens = lexer.tokenize().unwrap();
        let mut parser = Parser::new(tokens);
        let program = parser.parse_program().unwrap();
        assert_eq!(program.structs.len(), 1);
        assert_eq!(program.structs[0].name, "Node");
    }
}
