use crate::ast::Type;
use crate::diagnostics::{Diagnostic, Span};
use crate::vm::value::{Pointer, Value};
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub struct MemoryBlock {
    pub id: u32,
    pub desc: String,
    pub elements: Vec<Value>,
    pub is_array: bool,
    pub is_queue: bool,
    pub is_priority_queue: bool,
    pub is_min_heap: bool,
    pub is_map: bool,
    pub map_keys: HashMap<String, usize>,
    pub dims: Vec<usize>,
    pub initialized: Vec<bool>,
    pub is_uninitialized_local: bool,
    pub struct_name: Option<String>,
    pub elem_struct_name: Option<String>,
    pub elem_type: Option<Type>,
    pub owns_child_blocks: bool,
}

#[derive(Debug, Clone)]
pub struct VirtualMemory {
    blocks: HashMap<u32, MemoryBlock>,
    next_id: u32,
}

impl VirtualMemory {
    pub fn new() -> Self {
        let mut mem = Self {
            blocks: HashMap::new(),
            next_id: 1, // 0 留作 nullptr
        };
        // 注册空指针块 0
        mem.blocks.insert(
            0,
            MemoryBlock {
                id: 0,
                desc: "nullptr".to_string(),
                elements: vec![],
                is_array: false,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: false,
                map_keys: HashMap::new(),
                dims: vec![],
                initialized: vec![],
                is_uninitialized_local: false,
                struct_name: None,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        mem
    }

    pub fn allocate(&mut self, size: usize, initial: Value, desc: impl Into<String>) -> u32 {
        self.allocate_with_array(size, initial, desc, false)
    }

    pub fn allocate_array(&mut self, size: usize, initial: Value, desc: impl Into<String>) -> u32 {
        self.allocate_with_array(size, initial, desc, true)
    }

    pub fn allocate_array_with_dims(
        &mut self,
        size: usize,
        initial: Value,
        desc: impl Into<String>,
        dims: Vec<usize>,
    ) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        let actual_size = size.max(1);
        self.blocks.insert(
            id,
            MemoryBlock {
                id,
                desc: desc.into(),
                elements: vec![initial; actual_size],
                is_array: true,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: false,
                map_keys: HashMap::new(),
                dims,
                initialized: vec![true; actual_size],
                is_uninitialized_local: false,
                struct_name: None,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        id
    }

    pub fn allocate_with_array(&mut self, size: usize, initial: Value, desc: impl Into<String>, is_array: bool) -> u32 {
        let dims = if is_array { vec![size] } else { vec![] };
        let id = self.next_id;
        self.next_id += 1;
        let actual_size = if is_array { size } else { size.max(1) };
        self.blocks.insert(
            id,
            MemoryBlock {
                id,
                desc: desc.into(),
                elements: vec![initial; actual_size],
                is_array,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: false,
                map_keys: HashMap::new(),
                dims,
                initialized: vec![true; actual_size],
                is_uninitialized_local: false,
                struct_name: None,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        id
    }

    pub fn allocate_local_uninit(&mut self, size: usize, initial: Value, desc: impl Into<String>) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        let actual_size = size.max(1);
        self.blocks.insert(
            id,
            MemoryBlock {
                id,
                desc: desc.into(),
                elements: vec![initial; actual_size],
                is_array: false,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: false,
                map_keys: HashMap::new(),
                dims: vec![],
                initialized: vec![false; actual_size],
                is_uninitialized_local: true,
                struct_name: None,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        id
    }

    pub fn allocate_struct(
        &mut self,
        elements: Vec<Value>,
        desc: impl Into<String>,
        is_uninit: bool,
        struct_name: Option<String>,
    ) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        let actual_size = elements.len().max(1);
        let actual_elements = if elements.is_empty() { vec![Value::Int(0)] } else { elements };
        self.blocks.insert(
            id,
            MemoryBlock {
                id,
                desc: desc.into(),
                elements: actual_elements,
                is_array: false,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: false,
                map_keys: HashMap::new(),
                dims: vec![],
                initialized: vec![!is_uninit; actual_size],
                is_uninitialized_local: is_uninit,
                struct_name,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        id
    }

    pub fn get_struct_name(&self, block_id: u32) -> Option<&str> {
        self.blocks.get(&block_id).and_then(|b| b.struct_name.as_deref())
    }

    pub fn is_struct(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.struct_name.is_some()).unwrap_or(false)
    }

    pub fn allocate_map(&mut self, desc: impl Into<String>) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        self.blocks.insert(
            id,
            MemoryBlock {
                id,
                desc: desc.into(),
                elements: Vec::new(),
                is_array: false,
                is_queue: false,
                is_priority_queue: false,
                is_min_heap: false,
                is_map: true,
                map_keys: HashMap::new(),
                dims: vec![],
                initialized: Vec::new(),
                is_uninitialized_local: false,
                struct_name: None,
                elem_struct_name: None,
                elem_type: None,
                owns_child_blocks: false,
            },
        );
        id
    }

    pub fn is_map(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.is_map).unwrap_or(false)
    }

    pub fn map_get_or_insert_slot(&mut self, block_id: u32, key: &str, default_val: Value) -> usize {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if let Some(&idx) = block.map_keys.get(key) {
                idx
            } else {
                let idx = block.elements.len();
                block.elements.push(default_val);
                block.initialized.push(true);
                block.map_keys.insert(key.to_string(), idx);
                idx
            }
        } else {
            0
        }
    }

    pub fn map_size(&self, block_id: u32) -> usize {
        self.blocks.get(&block_id).map(|b| b.map_keys.len()).unwrap_or(0)
    }

    pub fn map_empty(&self, block_id: u32) -> bool {
        self.map_size(block_id) == 0
    }

    pub fn map_count(&self, block_id: u32, key: &str) -> i32 {
        if let Some(b) = self.blocks.get(&block_id) {
            if b.map_keys.contains_key(key) { 1 } else { 0 }
        } else {
            0
        }
    }

    pub fn map_clear(&mut self, block_id: u32) {
        if let Some(b) = self.blocks.get_mut(&block_id) {
            b.elements.clear();
            b.initialized.clear();
            b.map_keys.clear();
        }
    }

    pub fn map_keys(&self, block_id: u32) -> Vec<String> {
        if let Some(b) = self.blocks.get(&block_id) {
            let mut keys: Vec<String> = b.map_keys.keys().cloned().collect();
            keys.sort();
            keys
        } else {
            Vec::new()
        }
    }

    pub fn get_all_blocks(&self) -> &HashMap<u32, MemoryBlock> {
        &self.blocks
    }

    pub fn get_block(&self, block_id: u32) -> Option<&MemoryBlock> {
        self.blocks.get(&block_id)
    }

    pub fn is_array(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.is_array).unwrap_or(false)
    }

    pub fn get_dims(&self, block_id: u32) -> &[usize] {
        self.blocks.get(&block_id).map(|b| b.dims.as_slice()).unwrap_or(&[])
    }

    pub fn free(&mut self, id: u32) {
        if id != 0 {
            if let Some(removed) = self.blocks.remove(&id) {
                if removed.owns_child_blocks {
                    for elem in removed.elements {
                        if let Value::Pointer(p) = elem {
                            if p.block_id != 0 {
                                self.free(p.block_id);
                            }
                        }
                    }
                }
            }
        }
    }

    pub fn read(&self, ptr: &Pointer, span: Span) -> Result<Value, Diagnostic> {
        if ptr.block_id == 0 {
            return Err(Diagnostic::error(
                "运行时错误：空指针解引用 (nullptr dereference)",
                span,
            ));
        }

        let block = self.blocks.get(&ptr.block_id).ok_or_else(|| {
            Diagnostic::error(
                "运行时错误：非法指针访问，该内存已被释放或不存在",
                span,
            )
        })?;

        if ptr.offset < 0 || (ptr.offset as usize) >= block.elements.len() {
            let max_idx = block.elements.len().saturating_sub(1);
            return Err(Diagnostic::error(
                format!(
                    "运行时错误：数组/内存越界访问！'{}' 有效下标范围为 [0, {}]，实际访问了非法偏移量 {}",
                    block.desc, max_idx, ptr.offset
                ),
                span,
            ));
        }

        let elem = &block.elements[ptr.offset as usize];
        if let Some(c_idx) = ptr.char_offset {
            if let Value::String(ref s) = elem {
                if c_idx < 0 || (c_idx as usize) >= s.len() {
                    let max_idx = s.len().saturating_sub(1);
                    return Err(Diagnostic::error(
                        format!(
                            "运行时错误：字符串下标越界！有效字符下标为 [0, {}]，实际访问了 {}",
                            max_idx, c_idx
                        ),
                        span,
                    ));
                }
                let ch = s.as_bytes()[c_idx as usize] as char;
                return Ok(Value::Char(ch));
            } else {
                return Err(Diagnostic::error("字符下标仅可用于字符串", span));
            }
        }

        Ok(elem.clone())
    }

    pub fn write(&mut self, ptr: &Pointer, val: Value, span: Span) -> Result<(), Diagnostic> {
        if ptr.block_id == 0 {
            return Err(Diagnostic::error(
                "运行时错误：尝试向空指针地址写入数据 (nullptr dereference)",
                span,
            ));
        }

        let block = self.blocks.get_mut(&ptr.block_id).ok_or_else(|| {
            Diagnostic::error(
                "运行时错误：尝试向非法内存地址写入数据",
                span,
            )
        })?;

        if ptr.offset < 0 || (ptr.offset as usize) >= block.elements.len() {
            let max_idx = block.elements.len().saturating_sub(1);
            return Err(Diagnostic::error(
                format!(
                    "运行时错误：数组/内存写入越界！'{}' 有效下标范围为 [0, {}]，实际写入了非法偏移量 {}",
                    block.desc, max_idx, ptr.offset
                ),
                span,
            ));
        }

        if let Some(c_idx) = ptr.char_offset {
            let elem = &mut block.elements[ptr.offset as usize];
            if let Value::String(ref mut s) = elem {
                if c_idx < 0 || (c_idx as usize) >= s.len() {
                    let max_idx = s.len().saturating_sub(1);
                    return Err(Diagnostic::error(
                        format!(
                            "运行时错误：字符串修改越界！有效字符下标为 [0, {}]，实际写入了 {}",
                            max_idx, c_idx
                        ),
                        span,
                    ));
                }
                let ch = val.to_char();
                let mut bytes = s.clone().into_bytes();
                bytes[c_idx as usize] = ch as u8;
                *s = String::from_utf8(bytes).unwrap_or_else(|_| s.clone());
                return Ok(());
            } else {
                return Err(Diagnostic::error("字符下标仅可用于字符串", span));
            }
        }

        let offset = ptr.offset as usize;
        block.elements[offset] = val;
        if offset < block.initialized.len() {
            block.initialized[offset] = true;
        }
        Ok(())
    }

    pub fn check_and_mark_uninit(&mut self, ptr: &Pointer, line: usize) -> Option<String> {
        if ptr.block_id == 0 {
            return None;
        }
        if let Some(block) = self.blocks.get_mut(&ptr.block_id) {
            if block.is_uninitialized_local {
                let offset = ptr.offset as usize;
                if offset < block.initialized.len() && !block.initialized[offset] {
                    block.initialized[offset] = true;
                    return Some(format!(
                        "[警告] main.cpp:{}: 局部变量 '{}' 未显式赋初值即被读取（是不是没有提供输入数据？）！在正规竞赛评测 (GCC) 中初值为随机脏数据，会导致错误。\n",
                        line, block.desc
                    ));
                }
            }
        }
        None
    }

    pub fn resize_block(&mut self, block_id: u32, new_size: usize, initial: Value) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.elements.resize(new_size, initial);
            block.initialized.resize(new_size, true);
        }
    }

    pub fn get_block_len(&self, block_id: u32) -> usize {
        self.blocks.get(&block_id).map(|b| b.elements.len()).unwrap_or(0)
    }

    pub fn get_block_slice_mut(&mut self, block_id: u32) -> Option<&mut [Value]> {
        self.blocks.get_mut(&block_id).map(|b| b.elements.as_mut_slice())
    }

    pub fn get_block_elements(&self, block_id: u32) -> Option<Vec<Value>> {
        self.blocks.get(&block_id).map(|b| b.elements.clone())
    }

    pub fn set_block_elements(&mut self, block_id: u32, elements: Vec<Value>) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            let len = elements.len();
            block.elements = elements;
            block.initialized = vec![true; len];
        }
    }

    pub fn is_queue(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.is_queue).unwrap_or(false)
    }

    pub fn set_is_queue(&mut self, block_id: u32, is_queue: bool) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.is_queue = is_queue;
        }
    }

    pub fn is_priority_queue(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.is_priority_queue).unwrap_or(false)
    }

    pub fn is_min_heap(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.is_min_heap).unwrap_or(false)
    }

    pub fn set_elem_struct_name(&mut self, block_id: u32, name: Option<String>) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.elem_struct_name = name;
        }
    }

    pub fn get_elem_struct_name(&self, block_id: u32) -> Option<&str> {
        self.blocks.get(&block_id).and_then(|b| b.elem_struct_name.as_deref())
    }

    pub fn set_elem_type(&mut self, block_id: u32, ty: Option<Type>) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.elem_type = ty;
        }
    }

    pub fn get_elem_type(&self, block_id: u32) -> Option<Type> {
        self.blocks.get(&block_id).and_then(|b| b.elem_type.clone())
    }

    pub fn set_owns_child_blocks(&mut self, block_id: u32, owns: bool) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.owns_child_blocks = owns;
        }
    }

    pub fn owns_child_blocks(&self, block_id: u32) -> bool {
        self.blocks.get(&block_id).map(|b| b.owns_child_blocks).unwrap_or(false)
    }

    pub fn push_raw_element(&mut self, block_id: u32, val: Value) -> usize {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.elements.push(val);
            block.initialized.push(true);
            block.elements.len() - 1
        } else {
            0
        }
    }

    pub fn pop_raw_element(&mut self, block_id: u32) -> Option<Value> {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if block.elements.is_empty() {
                return None;
            }
            if !block.initialized.is_empty() {
                block.initialized.pop();
            }
            block.elements.pop()
        } else {
            None
        }
    }

    pub fn swap_elements(&mut self, block_id: u32, i: usize, j: usize) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if i < block.elements.len() && j < block.elements.len() {
                block.elements.swap(i, j);
                if i < block.initialized.len() && j < block.initialized.len() {
                    block.initialized.swap(i, j);
                }
            }
        }
    }

    pub fn set_is_priority_queue(&mut self, block_id: u32, is_min_heap: bool) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.is_priority_queue = true;
            block.is_min_heap = is_min_heap;
        }
    }

    pub fn priority_queue_push(&mut self, block_id: u32, val: Value) {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            block.elements.push(val);
            block.initialized.push(true);
            let is_min = block.is_min_heap;
            let mut idx = block.elements.len() - 1;
            while idx > 0 {
                let parent = (idx - 1) / 2;
                let should_swap = if is_min {
                    block.elements[idx] < block.elements[parent]
                } else {
                    block.elements[idx] > block.elements[parent]
                };
                if should_swap {
                    block.elements.swap(idx, parent);
                    idx = parent;
                } else {
                    break;
                }
            }
        }
    }

    pub fn priority_queue_pop(&mut self, block_id: u32) -> Option<Value> {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if block.elements.is_empty() {
                return None;
            }
            let len = block.elements.len();
            block.elements.swap(0, len - 1);
            let popped = block.elements.pop();
            block.initialized.pop();
            if !block.elements.is_empty() {
                let is_min = block.is_min_heap;
                let mut idx = 0;
                let n = block.elements.len();
                loop {
                    let left = 2 * idx + 1;
                    let right = 2 * idx + 2;
                    let mut best = idx;

                    if left < n {
                        let better = if is_min {
                            block.elements[left] < block.elements[best]
                        } else {
                            block.elements[left] > block.elements[best]
                        };
                        if better {
                            best = left;
                        }
                    }
                    if right < n {
                        let better = if is_min {
                            block.elements[right] < block.elements[best]
                        } else {
                            block.elements[right] > block.elements[best]
                        };
                        if better {
                            best = right;
                        }
                    }

                    if best != idx {
                        block.elements.swap(idx, best);
                        idx = best;
                    } else {
                        break;
                    }
                }
            }
            return popped;
        }
        None
    }

    pub fn priority_queue_top(&self, block_id: u32) -> Option<Value> {
        self.blocks.get(&block_id).and_then(|b| b.elements.first().cloned())
    }

    pub fn array_pop_back(&mut self, block_id: u32) -> Option<Value> {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if !block.elements.is_empty() {
                if !block.initialized.is_empty() {
                    block.initialized.pop();
                }
                return block.elements.pop();
            }
        }
        None
    }

    pub fn queue_pop_front(&mut self, block_id: u32) -> Option<Value> {
        if let Some(block) = self.blocks.get_mut(&block_id) {
            if !block.elements.is_empty() {
                if !block.initialized.is_empty() {
                    block.initialized.remove(0);
                }
                return Some(block.elements.remove(0));
            }
        }
        None
    }

    pub fn get_first(&self, block_id: u32) -> Option<Value> {
        self.blocks.get(&block_id).and_then(|b| b.elements.first().cloned())
    }

    pub fn get_last(&self, block_id: u32) -> Option<Value> {
        self.blocks.get(&block_id).and_then(|b| b.elements.last().cloned())
    }
}
