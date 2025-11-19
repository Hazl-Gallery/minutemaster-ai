import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Mic, 
  Square, 
  FileText, 
  Bot, 
  Download, 
  RefreshCw, 
  Clock, 
  AlertCircle 
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { AppStatus, IWindow, SpeechRecognitionEvent, SpeechRecognitionErrorEvent } from './types';
import { transcribeAudioWithGemini, summarizeMeetingWithGemini } from './services/geminiService';
import { AudioVisualizer } from './components/AudioVisualizer';

export default function App() {
  // State
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [summary, setSummary] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  
  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllStreams();
    };
  }, []);

  // Format time helper
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Initialize Speech Recognition for "Real-time" feedback
  const startSpeechRecognition = () => {
    const w = window as unknown as IWindow;
    const SpeechRecognition = w.SpeechRecognition || w.webkitSpeechRecognition;

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let interimTranscript = '';
        let finalLiveTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalLiveTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        
        // Append to existing transcript rather than replacing, for the live view
        if (finalLiveTranscript) {
             setLiveTranscript(prev => prev + ' ' + finalLiveTranscript);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        console.warn("Speech recognition error", event.error);
      };

      recognition.start();
      recognitionRef.current = recognition;
    } else {
      console.warn("Web Speech API not supported in this browser.");
    }
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
  };

  const stopAllStreams = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    stopSpeechRecognition();
  };

  const startRecording = async () => {
    setError(null);
    setLiveTranscript('');
    setFinalTranscript('');
    setSummary('');
    setElapsedTime(0);
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Determine supported mime type
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') 
        ? 'audio/webm' 
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

      if (!mimeType) {
        throw new Error("No supported audio mime type found.");
      }

      const mediaRecorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start();
      setStatus(AppStatus.RECORDING);
      
      // Start timer
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);

      // Start real-time visual transcription
      startSpeechRecognition();

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to access microphone");
      setStatus(AppStatus.ERROR);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && status === AppStatus.RECORDING) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: mediaRecorderRef.current?.mimeType || 'audio/webm' });
        audioBlobRef.current = blob;
        setStatus(AppStatus.PROCESSING);
        stopAllStreams();
        
        // Trigger Gemini Processing
        await processAudio(blob);
      };
    }
  };

  const processAudio = async (blob: Blob) => {
    try {
      // Step 1: Accurate Transcription with Gemini 2.5 Flash
      // Note: We prefer Gemini's transcript over the Web Speech API one for the final record
      const transcript = await transcribeAudioWithGemini(blob);
      setFinalTranscript(transcript);

      // Step 2: Summarization with Gemini 2.5 Flash
      const meetingSummary = await summarizeMeetingWithGemini(transcript);
      setSummary(meetingSummary);

      setStatus(AppStatus.COMPLETED);
    } catch (err: any) {
      console.error("Processing error:", err);
      setError(err.message || "Failed to process audio with Gemini.");
      setStatus(AppStatus.ERROR);
    }
  };

  const downloadTranscript = () => {
    if (!finalTranscript) return;
    const blob = new Blob([finalTranscript], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript-${new Date().toISOString()}.txt`;
    a.click();
  };

  const downloadSummary = () => {
    if (!summary) return;
    const blob = new Blob([summary], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `summary-${new Date().toISOString()}.md`;
    a.click();
  };

  const resetApp = () => {
    setStatus(AppStatus.IDLE);
    setLiveTranscript('');
    setFinalTranscript('');
    setSummary('');
    setElapsedTime(0);
    setError(null);
  };

  return (
    <div className="flex flex-col h-full max-w-6xl mx-auto p-4 md:p-6 lg:p-8 gap-6">
      
      {/* Header */}
      <header className="flex items-center justify-between pb-6 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
             <Bot className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">MinuteMaster AI</h1>
            <p className="text-slate-400 text-xs font-medium">POWERED BY GEMINI 2.5 FLASH</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {status === AppStatus.COMPLETED && (
             <button 
               onClick={resetApp}
               className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors text-sm font-medium"
             >
               <RefreshCw size={16} />
               New Recording
             </button>
          )}
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-0">
        
        {/* Left Panel: Controls & Live View */}
        <div className="lg:col-span-5 flex flex-col gap-6 h-full min-h-0">
          
          {/* Recorder Card */}
          <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 shadow-xl backdrop-blur-sm flex flex-col gap-6">
            
            {/* Timer Display */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-400">
                <Clock size={18} />
                <span className="text-sm font-medium uppercase tracking-wider">Duration</span>
              </div>
              <span className={`text-4xl font-mono font-light tracking-tighter ${status === AppStatus.RECORDING ? 'text-red-400 animate-pulse' : 'text-slate-200'}`}>
                {formatTime(elapsedTime)}
              </span>
            </div>

            {/* Visualizer */}
            <AudioVisualizer stream={streamRef.current} isRecording={status === AppStatus.RECORDING} />

            {/* Control Button */}
            <div className="flex justify-center">
              {status === AppStatus.IDLE || status === AppStatus.COMPLETED ? (
                <button
                  onClick={startRecording}
                  className="group relative w-20 h-20 rounded-full flex items-center justify-center bg-red-500 hover:bg-red-600 transition-all shadow-lg hover:shadow-red-500/40 active:scale-95"
                >
                  <span className="absolute inset-0 rounded-full bg-red-500 opacity-20 group-hover:animate-ping"></span>
                  <Mic className="w-8 h-8 text-white" fill="white" />
                </button>
              ) : status === AppStatus.RECORDING ? (
                <button
                  onClick={stopRecording}
                  className="w-20 h-20 rounded-full flex items-center justify-center bg-slate-800 border-2 border-red-500 hover:bg-slate-700 transition-all shadow-lg active:scale-95"
                >
                  <Square className="w-8 h-8 text-red-500" fill="currentColor" />
                </button>
              ) : (
                <div className="w-20 h-20 flex items-center justify-center">
                   <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                </div>
              )}
            </div>

            {status === AppStatus.PROCESSING && (
              <div className="text-center space-y-2 animate-pulse">
                <p className="text-indigo-400 font-medium">Transcribing & Summarizing...</p>
                <p className="text-slate-500 text-xs">Using Gemini 2.5 Flash</p>
              </div>
            )}

            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-3 text-red-400 text-sm">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <p>{error}</p>
              </div>
            )}
          </div>

          {/* Live Transcript Preview Card */}
          <div className="flex-1 bg-slate-900/30 border border-slate-800 rounded-2xl p-5 flex flex-col min-h-[200px]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${status === AppStatus.RECORDING ? 'bg-green-500' : 'bg-slate-600'}`}></div>
                Real-time Preview
              </h3>
              <span className="text-[10px] text-slate-500 uppercase border border-slate-700 px-1.5 py-0.5 rounded">Web Speech API</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 bg-slate-950/50 rounded-lg border border-slate-800/50 font-mono text-sm text-slate-400 leading-relaxed">
              {liveTranscript || (status === AppStatus.RECORDING ? "Listening..." : "Start recording to see live preview...")}
            </div>
          </div>
        </div>

        {/* Right Panel: Results */}
        <div className="lg:col-span-7 flex flex-col gap-6 h-full min-h-0">
          
          {/* Tabs / Results Area */}
          <div className="flex-1 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
            <div className="flex border-b border-slate-800">
              <div className="px-6 py-4 border-r border-slate-800 bg-slate-800/30">
                <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <FileText size={16} className="text-indigo-400" />
                  Results
                </h2>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8 scroll-smooth">
              {status === AppStatus.COMPLETED ? (
                <>
                  {/* Summary Section */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-medium text-white flex items-center gap-2">
                        <Bot size={18} className="text-purple-400" />
                        AI Summary
                      </h3>
                      <button onClick={downloadSummary} className="text-slate-400 hover:text-white transition-colors" title="Download Summary">
                        <Download size={16} />
                      </button>
                    </div>
                    <div className="prose prose-invert prose-sm max-w-none bg-slate-950/50 p-6 rounded-xl border border-purple-500/20 shadow-inner">
                      <ReactMarkdown>{summary}</ReactMarkdown>
                    </div>
                  </section>

                  {/* Transcript Section */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-medium text-white flex items-center gap-2">
                        <FileText size={18} className="text-indigo-400" />
                        Full Transcript
                      </h3>
                       <button onClick={downloadTranscript} className="text-slate-400 hover:text-white transition-colors" title="Download Transcript">
                        <Download size={16} />
                      </button>
                    </div>
                    <div className="whitespace-pre-wrap text-slate-300 text-sm leading-relaxed bg-slate-950/50 p-6 rounded-xl border border-slate-800">
                      {finalTranscript}
                    </div>
                  </section>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-4">
                  <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center">
                     {status === AppStatus.PROCESSING ? (
                       <RefreshCw className="animate-spin text-indigo-400" size={24} />
                     ) : (
                       <FileText size={24} />
                     )}
                  </div>
                  <p className="text-sm">
                    {status === AppStatus.PROCESSING 
                      ? "Gemini is analyzing your meeting..." 
                      : "Record audio to generate transcript and summary."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}