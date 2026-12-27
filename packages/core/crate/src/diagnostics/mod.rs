use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub struct Span {
    pub start_line: usize,
    pub start_col: usize,
    pub end_line: usize,
    pub end_col: usize,
    pub start_pos: usize,
    pub end_pos: usize,
}

impl Span {
    pub fn new(start_line: usize, start_col: usize, end_line: usize, end_col: usize, start_pos: usize, end_pos: usize) -> Self {
        Self {
            start_line,
            start_col,
            end_line,
            end_col,
            start_pos,
            end_pos,
        }
    }

    pub fn merge(&self, other: &Span) -> Self {
        Self {
            start_line: self.start_line.min(other.start_line),
            start_col: if self.start_line <= other.start_line { self.start_col } else { other.start_col },
            end_line: self.end_line.max(other.end_line),
            end_col: if self.end_line >= other.end_line { self.end_col } else { other.end_col },
            start_pos: self.start_pos.min(other.start_pos),
            end_pos: self.end_pos.max(other.end_pos),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum DiagnosticSeverity {
    Error,
    Warning,
    Note,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Diagnostic {
    pub severity: DiagnosticSeverity,
    pub message: String,
    pub span: Span,
    pub suggestion: Option<String>,
}

impl Diagnostic {
    pub fn error(message: impl Into<String>, span: Span) -> Self {
        Self {
            severity: DiagnosticSeverity::Error,
            message: message.into(),
            span,
            suggestion: None,
        }
    }

    pub fn warning(message: impl Into<String>, span: Span) -> Self {
        Self {
            severity: DiagnosticSeverity::Warning,
            message: message.into(),
            span,
            suggestion: None,
        }
    }

    pub fn with_suggestion(mut self, suggestion: impl Into<String>) -> Self {
        self.suggestion = Some(suggestion.into());
        self
    }

    /// 格式化为类似 g++ / clang 风格的编译提示
    pub fn format_gcc(&self, filename: &str, source: &str) -> String {
        let lines: Vec<&str> = source.lines().collect();
        let sev_str = match self.severity {
            DiagnosticSeverity::Error => "error",
            DiagnosticSeverity::Warning => "warning",
            DiagnosticSeverity::Note => "note",
        };

        let mut output = format!(
            "{}:{}:{}: {}: {}\n",
            filename, self.span.start_line, self.span.start_col, sev_str, self.message
        );

        if self.span.start_line > 0 && self.span.start_line <= lines.len() {
            let line_idx = self.span.start_line - 1;
            let line_content = lines[line_idx];
            let line_num_str = format!("{:4} | ", self.span.start_line);
            output.push_str(&line_num_str);
            output.push_str(line_content);
            output.push('\n');

            let indent = " ".repeat(line_num_str.len() + self.span.start_col.saturating_sub(1));
            let length = if self.span.end_line == self.span.start_line && self.span.end_col >= self.span.start_col {
                (self.span.end_col - self.span.start_col).max(1)
            } else {
                1
            };
            let underline = "^".to_string() + &"~".repeat(length.saturating_sub(1));
            output.push_str(&format!("{}{}\n", indent, underline));
        }

        if let Some(ref sugg) = self.suggestion {
            output.push_str(&format!("  [提示建议]: {}\n", sugg));
        }

        output
    }
}
