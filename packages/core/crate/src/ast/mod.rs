use crate::diagnostics::Span;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Type {
    Void,
    Bool,
    Char,
    Int,        // 32-bit
    UInt,       // 32-bit unsigned
    LongLong,   // 64-bit
    ULongLong,  // 64-bit unsigned
    Float,      // 32-bit float
    Double,     // 64-bit float
    String,     // std::string
    Array(Box<Type>, usize), // e.g. int a[10]
    Pointer(Box<Type>),      // e.g. int*
    Reference(Box<Type>),    // e.g. int&
    Struct(String),          // e.g. struct Point
    Vector(Box<Type>),       // e.g. vector<int>
    Stack(Box<Type>),        // e.g. stack<char>
    Queue(Box<Type>),        // e.g. queue<int>
    PriorityQueue(Box<Type>, bool), // e.g. priority_queue<int> (false = max-heap, true = min-heap)
    Pair(Box<Type>, Box<Type>), // e.g. pair<int, int>
    Map(Box<Type>, Box<Type>),  // e.g. map<string, int>
    UnorderedMap(Box<Type>, Box<Type>), // e.g. unordered_map<string, int>
    TemplateParam(String),      // e.g. T in template<typename T>
    Auto,                       // e.g. auto x = ... or for (auto c : s)
}

impl Type {
    pub fn is_numeric(&self) -> bool {
        matches!(
            self,
            Type::Int | Type::UInt | Type::LongLong | Type::ULongLong | Type::Float | Type::Double | Type::Char | Type::Bool
        )
    }

    pub fn is_integer(&self) -> bool {
        matches!(self, Type::Int | Type::UInt | Type::LongLong | Type::ULongLong | Type::Char | Type::Bool)
    }

    pub fn is_floating(&self) -> bool {
        matches!(self, Type::Float | Type::Double)
    }

    pub fn get_array_dims(&self) -> Vec<usize> {
        let mut dims = Vec::new();
        let mut cur = self;
        while let Type::Array(inner, sz) = cur {
            dims.push(*sz);
            cur = inner;
        }
        dims
    }

    pub fn element_count(&self) -> usize {
        match self {
            Type::Array(elem, size) => {
                if *size == 0 {
                    0
                } else {
                    *size * elem.element_count()
                }
            }
            _ => 1,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Literal {
    Int(i64),
    LongLong(i64),
    Float(f64),
    Char(char),
    String(String),
    Bool(bool),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BinaryOp {
    // 算术
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    // 比较
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    // 逻辑
    And,
    Or,
    // 位运算
    BitAnd,
    BitOr,
    BitXor,
    Shl,
    Shr,
    // 赋值
    Assign,
    AddAssign,
    SubAssign,
    MulAssign,
    DivAssign,
    ModAssign,
    ShlAssign,
    ShrAssign,
    BitAndAssign,
    BitOrAssign,
    BitXorAssign,
    // I/O 流操作符
    StreamIn,  // >>
    StreamOut, // <<
    // 逗号运算符
    Comma,     // ,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum UnaryOp {
    Neg,     // -
    Not,     // !
    BitNot,  // ~
    PreInc,  // ++x
    PreDec,  // --x
    PostInc, // x++
    PostDec, // x--
    Deref,   // *p
    AddrOf,  // &x
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Expr {
    Literal(Literal, Span),
    Variable(String, Span),
    Binary {
        op: BinaryOp,
        left: Box<Expr>,
        right: Box<Expr>,
        span: Span,
    },
    Unary {
        op: UnaryOp,
        operand: Box<Expr>,
        span: Span,
    },
    Call {
        callee: String,
        args: Vec<Expr>,
        span: Span,
    },
    Member {
        object: Box<Expr>,
        member: String,
        is_arrow: bool,
        span: Span,
    },
    MethodCall {
        object: Box<Expr>,
        method: String,
        args: Vec<Expr>,
        is_arrow: bool,
        span: Span,
    },
    Index {
        array: Box<Expr>,
        index: Box<Expr>,
        span: Span,
    },
    Ternary {
        cond: Box<Expr>,
        then_expr: Box<Expr>,
        else_expr: Box<Expr>,
        span: Span,
    },
    Cast {
        target_type: Type,
        expr: Box<Expr>,
        span: Span,
    },
    VectorCtor {
        elem_type: Type,
        args: Vec<Expr>,
        span: Span,
    },
    InitList(Vec<Expr>, Span),
}

impl Expr {
    pub fn span(&self) -> Span {
        match self {
            Expr::Literal(_, s) => *s,
            Expr::Variable(_, s) => *s,
            Expr::Binary { span, .. } => *span,
            Expr::Unary { span, .. } => *span,
            Expr::Call { span, .. } => *span,
            Expr::Member { span, .. } => *span,
            Expr::MethodCall { span, .. } => *span,
            Expr::Index { span, .. } => *span,
            Expr::Ternary { span, .. } => *span,
            Expr::Cast { span, .. } => *span,
            Expr::VectorCtor { span, .. } => *span,
            Expr::InitList(_, span) => *span,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VarDecl {
    pub var_type: Type,
    pub name: String,
    pub init: Option<Expr>,
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub enum Stmt {
    Expr(Expr),
    VarDecls(Vec<VarDecl>),
    Block(Vec<Stmt>, Span),
    If {
        cond: Expr,
        then_branch: Box<Stmt>,
        else_branch: Option<Box<Stmt>>,
        span: Span,
    },
    While {
        cond: Expr,
        body: Box<Stmt>,
        span: Span,
    },
    DoWhile {
        body: Box<Stmt>,
        cond: Expr,
        span: Span,
    },
    For {
        init: Option<Box<Stmt>>,
        cond: Option<Expr>,
        step: Option<Expr>,
        body: Box<Stmt>,
        span: Span,
    },
    RangeFor {
        var_type: Type,
        var_name: String,
        is_ref: bool,
        is_const: bool,
        range_expr: Expr,
        body: Box<Stmt>,
        span: Span,
    },
    Return(Option<Expr>, Span),
    Break(Span),
    Continue(Span),
    Empty(Span),
}

impl Stmt {
    pub fn span(&self) -> Span {
        match self {
            Stmt::Expr(e) => e.span(),
            Stmt::VarDecls(decls) => {
                if let Some(first) = decls.first() {
                    first.span
                } else {
                    Span::default()
                }
            }
            Stmt::Block(_, s) => *s,
            Stmt::If { span, .. } => *span,
            Stmt::While { span, .. } => *span,
            Stmt::DoWhile { span, .. } => *span,
            Stmt::For { span, .. } => *span,
            Stmt::RangeFor { span, .. } => *span,
            Stmt::Return(_, s) => *s,
            Stmt::Break(s) => *s,
            Stmt::Continue(s) => *s,
            Stmt::Empty(s) => *s,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Param {
    pub param_type: Type,
    pub name: String,
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Function {
    pub name: String,
    pub return_type: Type,
    pub params: Vec<Param>,
    pub body: Option<Vec<Stmt>>, // None 代表前置声明
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TemplateFunction {
    pub name: String,
    pub template_params: Vec<String>,
    pub return_type: Type,
    pub params: Vec<Param>,
    pub body: Option<Vec<Stmt>>,
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StructDef {
    pub name: String,
    pub fields: Vec<(String, Type)>,
    #[serde(default)]
    pub methods: Vec<Function>,
    pub span: Span,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Program {
    pub structs: Vec<StructDef>,
    pub functions: Vec<Function>,
    pub template_functions: Vec<TemplateFunction>,
    pub globals: Vec<Stmt>,
    pub max_recursion_depth: Option<usize>,
    pub header_info: Option<crate::lexer::HeaderInfo>,
}
