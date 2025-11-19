export interface LogEntry {
  id: string;
  timestamp: Date;
  transcript: string;
  summary: string;
  audioBlob: Blob;
}

export enum AppStatus {
  IDLE = 'IDLE',
  RECORDING = 'RECORDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

// Web Speech API Type Definitions
export interface IWindow extends Window {
  webkitSpeechRecognition: any;
  SpeechRecognition: any;
}

export type SpeechRecognitionEvent = {
  results: {
    [key: number]: {
      // Fix: isFinal belongs to the SpeechRecognitionResult (the item in the list), not the list itself.
      isFinal: boolean;
      [key: number]: {
        transcript: string;
      };
    };
    length: number;
  };
  resultIndex: number;
};

export interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}