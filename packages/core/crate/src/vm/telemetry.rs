use serde::{Deserialize, Serialize};
use crate::builtins::DrawCommand;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoundingBox {
    pub min_x: f64,
    pub min_y: f64,
    pub max_x: f64,
    pub max_y: f64,
    pub width: f64,
    pub height: f64,
    pub aspect_ratio: f64,
}

impl Default for BoundingBox {
    fn default() -> Self {
        Self {
            min_x: 0.0,
            min_y: 0.0,
            max_x: 0.0,
            max_y: 0.0,
            width: 0.0,
            height: 0.0,
            aspect_ratio: 1.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GeometricTelemetry {
    pub is_closed: bool,
    pub displacement: f64,
    pub winding_number: f64,
    pub abs_turn_angle_sum: f64,
    pub total_commands: usize,
    pub total_line_count: usize,
    pub unique_edge_count: usize,
    pub overlap_ratio: f64,
    pub bounding_box: BoundingBox,
}

#[derive(Debug, Clone, PartialEq)]
pub struct LineSegment {
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
}

impl LineSegment {
    pub fn length(&self) -> f64 {
        ((self.x2 - self.x1).powi(2) + (self.y2 - self.y1).powi(2)).sqrt()
    }
}

#[derive(Debug, Clone)]
pub struct TelemetryTracker {
    pub algebraic_turn_sum: f64,
    pub abs_turn_angle_sum: f64,
    pub segments: Vec<LineSegment>,
    pub total_commands: usize,
    pub first_point: Option<[f64; 2]>,
    pub last_point: Option<[f64; 2]>,
    pub min_x: Option<f64>,
    pub min_y: Option<f64>,
    pub max_x: Option<f64>,
    pub max_y: Option<f64>,
}

impl Default for TelemetryTracker {
    fn default() -> Self {
        Self {
            algebraic_turn_sum: 0.0,
            abs_turn_angle_sum: 0.0,
            segments: Vec::new(),
            total_commands: 0,
            first_point: None,
            last_point: None,
            min_x: None,
            min_y: None,
            max_x: None,
            max_y: None,
        }
    }
}

impl TelemetryTracker {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn reset(&mut self) {
        *self = Self::default();
    }

    /// 记录创意扩展上报的转向角变更：正角度表示左转，负角度表示右转
    pub fn record_turn(&mut self, angle_delta: f64) {
        self.algebraic_turn_sum += angle_delta;
        self.abs_turn_angle_sum += angle_delta.abs();
    }

    /// 记录落笔绘制的矢量线段
    pub fn record_line(&mut self, x1: f64, y1: f64, x2: f64, y2: f64) {
        let seg = LineSegment { x1, y1, x2, y2 };
        if seg.length() < 1e-4 {
            return;
        }

        if self.first_point.is_none() {
            self.first_point = Some([x1, y1]);
        }
        self.last_point = Some([x2, y2]);

        self.update_bbox_point(x1, y1);
        self.update_bbox_point(x2, y2);

        self.segments.push(seg);
    }

    /// 记录生成的绘图指令并更新外包盒
    pub fn record_command(&mut self, cmd: &DrawCommand) {
        self.total_commands += 1;
        match cmd {
            DrawCommand::Line { x1, y1, x2, y2 } => {
                self.record_line(*x1, *y1, *x2, *y2);
            }
            DrawCommand::Rect { x, y, width, height } => {
                let fx = *x as f64;
                let fy = *y as f64;
                let fw = *width as f64;
                let fh = *height as f64;
                self.update_bbox_point(fx, fy);
                self.update_bbox_point(fx + fw, fy + fh);
            }
            DrawCommand::Circle { x, y, radius } => {
                let fx = *x as f64;
                let fy = *y as f64;
                let fr = *radius as f64;
                self.update_bbox_point(fx - fr, fy - fr);
                self.update_bbox_point(fx + fr, fy + fr);
            }
            DrawCommand::Ellipse { x, y, rx, ry } => {
                let fx = *x as f64;
                let fy = *y as f64;
                let frx = *rx as f64;
                let fry = *ry as f64;
                self.update_bbox_point(fx - frx, fy - fry);
                self.update_bbox_point(fx + frx, fy + fry);
            }
            DrawCommand::Point { x, y } => {
                self.update_bbox_point(*x as f64, *y as f64);
            }
            DrawCommand::Polygon { points } => {
                for p in points {
                    self.update_bbox_point(p[0], p[1]);
                }
            }
            DrawCommand::Sector { x, y, radius, .. } => {
                let fx = *x as f64;
                let fy = *y as f64;
                let fr = *radius as f64;
                self.update_bbox_point(fx - fr, fy - fr);
                self.update_bbox_point(fx + fr, fy + fr);
            }
            DrawCommand::HostSyscall { action, params, .. } => {
                match action.as_str() {
                    "line" if params.len() >= 4 => {
                        self.record_line(params[0], params[1], params[2], params[3]);
                    }
                    "rect" if params.len() >= 4 => {
                        let fx = params[0];
                        let fy = params[1];
                        let fw = params[2];
                        let fh = params[3];
                        self.update_bbox_point(fx, fy);
                        self.update_bbox_point(fx + fw, fy + fh);
                    }
                    "circle" if params.len() >= 3 => {
                        let fx = params[0];
                        let fy = params[1];
                        let fr = params[2];
                        self.update_bbox_point(fx - fr, fy - fr);
                        self.update_bbox_point(fx + fr, fy + fr);
                    }
                    "ellipse" if params.len() >= 4 => {
                        let fx = params[0];
                        let fy = params[1];
                        let frx = params[2];
                        let fry = params[3];
                        self.update_bbox_point(fx - frx, fy - fry);
                        self.update_bbox_point(fx + frx, fy + fry);
                    }
                    "point" | "dot" if params.len() >= 2 => {
                        self.update_bbox_point(params[0], params[1]);
                    }
                    "arc" if params.len() >= 3 => {
                        let fx = params[0];
                        let fy = params[1];
                        let fr = params[2];
                        self.update_bbox_point(fx - fr, fy - fr);
                        self.update_bbox_point(fx + fr, fy + fr);
                    }
                    "polygon" if params.len() >= 2 => {
                        for chunk in params.chunks(2) {
                            if chunk.len() == 2 {
                                self.update_bbox_point(chunk[0], chunk[1]);
                            }
                        }
                    }
                    "qbezier" if params.len() >= 6 => {
                        self.update_bbox_point(params[0], params[1]);
                        self.update_bbox_point(params[4], params[5]);
                    }
                    "bezier" if params.len() >= 8 => {
                        self.update_bbox_point(params[0], params[1]);
                        self.update_bbox_point(params[6], params[7]);
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }

    fn update_bbox_point(&mut self, x: f64, y: f64) {
        self.min_x = Some(self.min_x.map_or(x, |v| v.min(x)));
        self.min_y = Some(self.min_y.map_or(y, |v| v.min(y)));
        self.max_x = Some(self.max_x.map_or(x, |v| v.max(x)));
        self.max_y = Some(self.max_y.map_or(y, |v| v.max(y)));
    }

    /// 提取几何拓扑不变量与特征分析数据
    pub fn compute_telemetry(&self) -> GeometricTelemetry {
        let total_line_count = self.segments.len();
        let unique_edge_count = self.compute_unique_edges_count();

        let overlap_ratio = if unique_edge_count > 0 {
            (total_line_count as f64 / unique_edge_count as f64 * 100.0).round() / 100.0
        } else {
            1.0
        };

        let winding_number = (self.algebraic_turn_sum / 360.0 * 1000.0).round() / 1000.0;
        let abs_turn_angle_sum = (self.abs_turn_angle_sum * 100.0).round() / 100.0;

        let (is_closed, displacement) = match (self.first_point, self.last_point) {
            (Some(p1), Some(p2)) => {
                let dist = ((p2[0] - p1[0]).powi(2) + (p2[1] - p1[1]).powi(2)).sqrt();
                let rounded_dist = (dist * 100.0).round() / 100.0;
                (dist <= 2.5, rounded_dist)
            }
            _ => (false, 0.0),
        };

        let min_x = self.min_x.unwrap_or(0.0);
        let min_y = self.min_y.unwrap_or(0.0);
        let max_x = self.max_x.unwrap_or(0.0);
        let max_y = self.max_y.unwrap_or(0.0);
        let width = (max_x - min_x).max(0.0);
        let height = (max_y - min_y).max(0.0);
        let aspect_ratio = if height > 1e-4 {
            (width / height * 1000.0).round() / 1000.0
        } else if width > 1e-4 {
            999.0
        } else {
            1.0
        };

        let bounding_box = BoundingBox {
            min_x: (min_x * 100.0).round() / 100.0,
            min_y: (min_y * 100.0).round() / 100.0,
            max_x: (max_x * 100.0).round() / 100.0,
            max_y: (max_y * 100.0).round() / 100.0,
            width: (width * 100.0).round() / 100.0,
            height: (height * 100.0).round() / 100.0,
            aspect_ratio,
        };

        GeometricTelemetry {
            is_closed,
            displacement,
            winding_number,
            abs_turn_angle_sum,
            total_commands: self.total_commands,
            total_line_count,
            unique_edge_count,
            overlap_ratio,
            bounding_box,
        }
    }

    /// 矢量线段共线聚类与 1D 投影重叠区间合并算法
    fn compute_unique_edges_count(&self) -> usize {
        if self.segments.is_empty() {
            return 0;
        }

        struct CanonicalLineSegment {
            // 直线单位方向向量 (ux, uy)，已正规化到半平面
            ux: f64,
            uy: f64,
            // 原点到直线的有向距离 d = -uy * x + ux * y
            d: f64,
            // 沿直线方向的 1D 投影区间 [t_min, t_max]
            t_min: f64,
            t_max: f64,
        }

        let mut canonical_segs = Vec::new();

        for seg in &self.segments {
            let dx = seg.x2 - seg.x1;
            let dy = seg.y2 - seg.y1;
            let len = (dx * dx + dy * dy).sqrt();
            if len < 1e-4 {
                continue;
            }

            let mut ux = dx / len;
            let mut uy = dy / len;

            // 正规化方向向量到上半平面 (或者 x > 0，x 接近 0 时 y > 0)
            if ux < -1e-6 || (ux.abs() <= 1e-6 && uy < -1e-6) {
                ux = -ux;
                uy = -uy;
            }

            // 直线方程参数：法向量 n = (-uy, ux), d = n · P
            let d = -uy * seg.x1 + ux * seg.y1;

            // 投影标量 t = u · P
            let t1 = ux * seg.x1 + uy * seg.y1;
            let t2 = ux * seg.x2 + uy * seg.y2;
            let t_min = t1.min(t2);
            let t_max = t1.max(t2);

            canonical_segs.push(CanonicalLineSegment { ux, uy, d, t_min, t_max });
        }

        if canonical_segs.is_empty() {
            return 0;
        }

        // 共线聚类分组
        // 两条线段共线需满足：
        // 1. 方向平行：|u1 × u2| <= sin(2.5°) ≈ 0.043 且 u1 · u2 >= 0.99
        // 2. 原点有向距离相近：|d1 - d2| <= 2.5 px
        let mut clusters: Vec<Vec<CanonicalLineSegment>> = Vec::new();

        for seg in canonical_segs {
            let mut matched_cluster = None;
            for cluster in &mut clusters {
                let rep = &cluster[0];
                let cross = (seg.ux * rep.uy - seg.uy * rep.ux).abs();
                let dot = seg.ux * rep.ux + seg.uy * rep.uy;
                let dist_diff = (seg.d - rep.d).abs();

                if cross <= 0.045 && dot >= 0.99 && dist_diff <= 2.5 {
                    matched_cluster = Some(cluster);
                    break;
                }
            }

            if let Some(cluster) = matched_cluster {
                cluster.push(seg);
            } else {
                clusters.push(vec![seg]);
            }
        }

        // 在每个共线聚类内部，合并重叠或接触的 1D 区间
        let mut total_unique_edges = 0;

        for cluster in clusters {
            let mut intervals: Vec<(f64, f64)> = cluster.iter().map(|s| (s.t_min, s.t_max)).collect();
            intervals.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));

            let mut merged: Vec<(f64, f64)> = Vec::new();
            for (t_min, t_max) in intervals {
                if let Some(last) = merged.last_mut() {
                    // 若当前区间与上一区间重叠或端点在容差 2.5px 内相连
                    if t_min <= last.1 + 2.5 {
                        last.1 = last.1.max(t_max);
                    } else {
                        merged.push((t_min, t_max));
                    }
                } else {
                    merged.push((t_min, t_max));
                }
            }

            total_unique_edges += merged.len();
        }

        total_unique_edges
    }
}
