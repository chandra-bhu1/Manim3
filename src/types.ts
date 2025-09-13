export interface RequestResult {
  status: 'processing' | 'vision_done' | 'completed' | 'error';
  extracted_text?: string;
  final_answer?: string;
  error_message?: string;
}

export interface RequestResults {
  [key: string]: RequestResult;
}

export interface ManimScript {
  id: string;
  filename: string;
  stepIndex: number;
  content: string;
}
