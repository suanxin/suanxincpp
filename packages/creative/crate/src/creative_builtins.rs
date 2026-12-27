use suanxincpp_core::builtins::DrawCommand;

#[derive(Debug, Clone)]
pub struct AudioNote {
    pub frequency: f64,
    pub duration_ms: f64,
}

impl AudioNote {
    pub fn note_to_freq(note: &str) -> f64 {
        match note.to_ascii_uppercase().as_str() {
            "C4" | "1" => 261.63,
            "D4" | "2" => 293.66,
            "E4" | "3" => 329.63,
            "F4" | "4" => 349.23,
            "G4" | "5" => 392.00,
            "A4" | "6" => 440.00,
            "B4" | "7" => 493.88,
            "C5" | "I" => 523.25,
            "D5" => 587.33,
            "E5" => 659.25,
            "F5" => 698.46,
            "G5" => 783.99,
            "A5" => 880.00,
            "B5" => 987.77,
            _ => 440.00,
        }
    }
}

pub fn create_audio_command(action: &str, params: Vec<f64>, payload: String) -> DrawCommand {
    DrawCommand::HostSyscall {
        action: action.to_string(),
        params,
        payload,
    }
}
