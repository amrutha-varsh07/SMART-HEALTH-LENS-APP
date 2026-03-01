import React, { useState, useEffect, useRef } from 'react';
import { 
  Activity, 
  Upload, 
  History, 
  AlertCircle, 
  CheckCircle2, 
  AlertTriangle, 
  ChevronRight, 
  Download, 
  Volume2, 
  Languages, 
  User, 
  Calendar, 
  Trash2,
  ArrowLeft,
  Info,
  Stethoscope
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Markdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AnalysisResult, SavedReport, UserDetails, AnalysisSchema } from './types';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'ta', name: 'Tamil (தமிழ்)' },
  { code: 'hi', name: 'Hindi (हिन्दी)' },
  { code: 'te', name: 'Telugu (తెలుగు)' },
  { code: 'ml', name: 'Malayalam (മലയാളം)' },
  { code: 'kn', name: 'Kannada (ಕನ್ನಡ)' },
];

export default function App() {
  const [view, setView] = useState<'landing' | 'login' | 'form' | 'analysis' | 'history'>('landing');
  const [userDetails, setUserDetails] = useState<UserDetails>({ name: '', age: 30, gender: 'Male' });
  const [fileData, setFileData] = useState<{ data: string; mimeType: string } | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<SavedReport[]>([]);
  const [language, setLanguage] = useState('en');
  const [showSimplified, setShowSimplified] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/history');
      const data = await res.json();
      setHistory(data);
    } catch (err) {
      console.error('Failed to fetch history', err);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = [
      'text/plain', 
      'application/pdf', 
      'image/png', 
      'image/jpeg', 
      'image/webp',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Unsupported file format. Please upload a PDF, Image (JPG/PNG), or Text file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      // For images and PDFs, we need the base64 part only
      const base64 = result.split(',')[1] || result;
      setFileData({ data: base64, mimeType: file.type });
      setError(null);
    };
    
    if (file.type === 'text/plain') {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const analyzeReport = async () => {
    if (!userDetails.name || !fileData) {
      setError('Please provide your name and upload a report.');
      return;
    }

    setIsAnalyzing(true);
    setError(null);

    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("Gemini API key is not configured.");
      }

      const ai = new GoogleGenAI({ apiKey });
      const model = "gemini-3-flash-preview";

      const selectedLangName = LANGUAGES.find(l => l.code === language)?.name || 'English';

      const prompt = `
        You are a highly precise medical laboratory report analyzer. 
        Analyze the provided medical report for a patient named ${userDetails.name}, age ${userDetails.age}, gender ${userDetails.gender}.
        
        Instructions:
        1. BE EXTREMELY PRECISE: Extract every single medical parameter, its exact value, unit, and the reference range provided.
        2. Use your vision capabilities to read the document accurately.
        3. Classify the severity as "Normal", "Moderate", or "Critical" based strictly on the reference range.
        4. Provide a technical "medicalExplanation" and a "simplifiedExplanation".
        5. Explain the "reasoning" for the severity classification.
        6. Provide an "overall summary" and identify "noticeable symptoms".
        7. Provide lifestyle suggestions.
        8. DO NOT prescribe medication.
        9. If life-threatening, set isEmergency to true.
        10. Return the result in the specified JSON format.
        11. ALL text content MUST be in ${selectedLangName}.
      `;

      const response = await ai.models.generateContent({
        model,
        contents: {
          parts: [
            { inlineData: { data: fileData.data, mimeType: fileData.mimeType } },
            { text: prompt }
          ]
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: AnalysisSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
        },
      });

      const analysis = JSON.parse(response.text || "{}");
      setAnalysisResult(analysis);

      // Save to backend
      await fetch('/api/save-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...userDetails,
          analysis,
          textContent: "Multimodal Analysis"
        })
      });

      setView('analysis');
      fetchHistory();
    } catch (err: any) {
      console.error("Analysis error:", err);
      setError(err.message || 'Something went wrong during analysis.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const downloadPDF = () => {
    if (!analysisResult) return;

    const doc = new jsPDF();
    const date = format(new Date(), 'PPP');

    doc.setFontSize(22);
    doc.text('Smart Health Lens - Formal Analysis Report', 20, 20);
    
    doc.setFontSize(12);
    doc.text(`Patient: ${userDetails.name}`, 20, 35);
    doc.text(`Age: ${userDetails.age} | Gender: ${userDetails.gender}`, 20, 42);
    doc.text(`Date: ${date}`, 20, 49);
    doc.text(`Language: ${LANGUAGES.find(l => l.code === language)?.name}`, 20, 56);

    let y = 70;
    doc.setFontSize(16);
    doc.text('Overall Summary', 20, y);
    y += 10;
    doc.setFontSize(10);
    const splitSummary = doc.splitTextToSize(analysisResult.summary, 170);
    doc.text(splitSummary, 20, y);
    y += splitSummary.length * 5 + 10;

    doc.setFontSize(16);
    doc.text('Noticeable Symptoms', 20, y);
    y += 10;
    doc.setFontSize(10);
    analysisResult.noticeableSymptoms.forEach((s) => {
      doc.text(`• ${s}`, 20, y);
      y += 6;
    });
    y += 10;

    doc.setFontSize(16);
    doc.text('Medical Parameters', 20, y);
    y += 10;

    analysisResult.parameters.forEach((p) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(12);
      doc.text(`${p.name}: ${p.value} ${p.unit} (Ref: ${p.referenceRange})`, 20, y);
      y += 6;
      doc.setFontSize(10);
      doc.text(`Severity: ${p.severity}`, 20, y);
      y += 6;
      const explanation = showSimplified ? p.simplifiedExplanation : p.medicalExplanation;
      const splitExp = doc.splitTextToSize(explanation, 170);
      doc.text(splitExp, 20, y);
      y += splitExp.length * 5 + 10;
    });

    doc.save(`Formal_Health_Report_${userDetails.name.replace(/\s+/g, '_')}.pdf`);
  };

  const speakText = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    window.speechSynthesis.speak(utterance);
  };

  const deleteHistoryItem = async (id: number) => {
    try {
      await fetch(`/api/history/${id}`, { method: 'DELETE' });
      fetchHistory();
    } catch (err) {
      console.error('Failed to delete', err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-black text-white">
      {/* Header */}
      <header className="bg-slate-900 border-b border-blue-900/50 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer" 
            onClick={() => setView('landing')}
          >
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-900/40">
              <Stethoscope size={24} />
            </div>
            <h1 className="text-xl font-display font-bold text-white hidden sm:block">
              Smart Health Lens
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={() => setView('history')}
              className="p-2 text-slate-400 hover:bg-slate-800 rounded-full transition-colors"
              title="History"
            >
              <History size={20} />
            </button>
            <div className="flex items-center gap-1 bg-slate-800 rounded-full px-3 py-1.5 border border-slate-700">
              <Languages size={16} className="text-slate-400" />
              <span className="text-sm font-medium text-white">
                {LANGUAGES.find(l => l.code === language)?.name}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-grow max-w-7xl mx-auto w-full px-4 py-8">
        <AnimatePresence mode="wait">
          {view === 'landing' && (
            <motion.div 
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="max-w-3xl mx-auto text-center space-y-8 py-12"
            >
              <div className="space-y-4">
                <h2 className="text-5xl font-display font-black tracking-tight text-white leading-tight">
                  Understand Your Lab Reports <span className="text-blue-500">Instantly.</span>
                </h2>
                <p className="text-xl text-slate-400 leading-relaxed">
                  AI-powered analysis that translates complex medical data into clear, 
                  actionable insights for your health journey.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                {[
                  { icon: <Activity className="text-blue-500" />, title: "Parameter Extraction", desc: "Automatically identifies key health markers." },
                  { icon: <AlertTriangle className="text-amber-500" />, title: "Severity Analysis", desc: "Classifies results into Normal, Moderate, or Critical." },
                  { icon: <CheckCircle2 className="text-emerald-500" />, title: "Simple Explanations", desc: "No more medical jargon. Easy to understand info." }
                ].map((feature, i) => (
                  <div key={i} className="medical-card p-6 space-y-3">
                    <div className="w-12 h-12 bg-slate-800 rounded-lg flex items-center justify-center">
                      {feature.icon}
                    </div>
                    <h3 className="font-bold text-white">{feature.title}</h3>
                    <p className="text-sm text-slate-400">{feature.desc}</p>
                  </div>
                ))}
              </div>

              <div className="pt-8">
                <button 
                  onClick={() => setView('login')}
                  className="btn-primary flex items-center gap-2 mx-auto"
                >
                  Get Started
                  <ChevronRight size={20} />
                </button>
              </div>

              <div className="bg-amber-900/20 border border-amber-900/50 p-4 rounded-xl flex gap-3 text-left">
                <Info className="text-amber-500 shrink-0" size={20} />
                <p className="text-sm text-amber-200">
                  <strong>Medical Disclaimer:</strong> This tool is for informational purposes only and does not replace professional medical advice, diagnosis, or treatment. Always seek the advice of your physician.
                </p>
              </div>
            </motion.div>
          )}

          {view === 'login' && (
            <motion.div 
              key="login"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md mx-auto space-y-8"
            >
              <div className="text-center space-y-2">
                <h2 className="text-3xl font-display font-bold">Welcome</h2>
                <p className="text-slate-400">Please select your preferred language</p>
              </div>

              <div className="medical-card p-8 space-y-6">
                <div className="space-y-4">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => {
                        setLanguage(l.code);
                        setView('form');
                      }}
                      className={cn(
                        "w-full p-4 rounded-xl border text-left transition-all flex items-center justify-between group",
                        language === l.code 
                          ? "bg-blue-600 border-blue-500 text-white" 
                          : "bg-slate-800 border-slate-700 text-slate-300 hover:border-blue-500"
                      )}
                    >
                      <span className="font-bold">{l.name}</span>
                      <ChevronRight size={18} className={cn(
                        "transition-transform group-hover:translate-x-1",
                        language === l.code ? "text-white" : "text-slate-500"
                      )} />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {view === 'form' && (
            <motion.div 
              key="form"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl mx-auto space-y-8"
            >
              <div className="flex items-center gap-4">
                <button onClick={() => setView('login')} className="p-2 hover:bg-slate-800 rounded-full">
                  <ArrowLeft size={20} />
                </button>
                <h2 className="text-2xl font-display font-bold">Patient Details</h2>
              </div>

              <div className="medical-card p-8 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold text-slate-300">Full Name</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                      <input 
                        type="text" 
                        value={userDetails.name}
                        onChange={(e) => setUserDetails({...userDetails, name: e.target.value})}
                        className="w-full pl-10 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        placeholder="John Doe"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-slate-300">Age</label>
                      <input 
                        type="number" 
                        value={userDetails.age}
                        onChange={(e) => setUserDetails({...userDetails, age: parseInt(e.target.value)})}
                        className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-semibold text-slate-300">Gender</label>
                      <select 
                        value={userDetails.gender}
                        onChange={(e) => setUserDetails({...userDetails, gender: e.target.value})}
                        className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="text-sm font-semibold text-slate-300">Upload Report (Image, PDF, or Text)</label>
                  <div 
                    className={cn(
                      "border-2 border-dashed rounded-2xl p-12 text-center transition-all cursor-pointer",
                      fileData ? "border-blue-500 bg-blue-900/20" : "border-slate-700 hover:border-blue-500"
                    )}
                    onClick={() => document.getElementById('file-upload')?.click()}
                  >
                    <input 
                      id="file-upload" 
                      type="file" 
                      className="hidden" 
                      onChange={handleFileUpload}
                      accept=".txt,.pdf,.jpg,.jpeg,.png,.webp"
                    />
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-16 h-16 bg-slate-800 rounded-full shadow-sm flex items-center justify-center text-blue-500">
                        {fileData ? <CheckCircle2 size={32} /> : <Upload size={32} />}
                      </div>
                      {fileData ? (
                        <div className="space-y-1">
                          <p className="font-bold text-blue-400">Report Loaded Successfully</p>
                          <p className="text-sm text-blue-300/60">Ready for high-precision analysis</p>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <p className="font-bold text-slate-300">Click to upload or drag and drop</p>
                          <p className="text-sm text-slate-500">Supports Images, PDF, and Text files</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="bg-rose-900/20 border border-rose-900/50 p-4 rounded-xl flex gap-3 text-rose-400">
                    <AlertCircle size={20} className="shrink-0" />
                    <p className="text-sm">{error}</p>
                  </div>
                )}

                <button 
                  onClick={analyzeReport}
                  disabled={isAnalyzing || !fileData || !userDetails.name}
                  className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                >
                  {isAnalyzing ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Analyzing Report...
                    </>
                  ) : (
                    <>
                      <Activity size={20} />
                      Analyze Now
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {view === 'analysis' && analysisResult && (
            <motion.div 
              key="analysis"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-8"
            >
              {analysisResult.isEmergency && (
                <div className="bg-rose-600 text-white p-6 rounded-2xl shadow-xl shadow-rose-900/40 flex items-center gap-4 animate-pulse-red">
                  <AlertCircle size={40} className="shrink-0" />
                  <div>
                    <h3 className="text-xl font-bold">Emergency Alert Detected</h3>
                    <p className="opacity-90">{analysisResult.emergencyMessage}</p>
                  </div>
                </div>
              )}

              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <h2 className="text-3xl font-display font-black">Analyzed Report</h2>
                  <p className="text-slate-400">Patient: {userDetails.name} | {userDetails.age}y {userDetails.gender}</p>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={downloadPDF}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-700 rounded-xl hover:bg-slate-800 transition-colors"
                  >
                    <Download size={18} />
                    Download PDF
                  </button>
                </div>
              </div>

              {/* Formal Report Layout */}
              <div className="medical-card p-8 space-y-10 border-t-4 border-t-blue-600">
                {/* Parallel Toggle Boxes */}
                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => setShowSimplified(false)}
                    className={cn(
                      "p-6 rounded-2xl border-2 transition-all text-center space-y-2",
                      !showSimplified 
                        ? "bg-blue-600/20 border-blue-500 text-white shadow-lg shadow-blue-900/20" 
                        : "bg-slate-900/50 border-slate-800 text-slate-500 hover:border-slate-700"
                    )}
                  >
                    <Stethoscope size={24} className="mx-auto" />
                    <span className="block font-bold uppercase tracking-widest text-xs">Medical Terms</span>
                  </button>
                  <button 
                    onClick={() => setShowSimplified(true)}
                    className={cn(
                      "p-6 rounded-2xl border-2 transition-all text-center space-y-2",
                      showSimplified 
                        ? "bg-blue-600/20 border-blue-500 text-white shadow-lg shadow-blue-900/20" 
                        : "bg-slate-900/50 border-slate-800 text-slate-500 hover:border-slate-700"
                    )}
                  >
                    <CheckCircle2 size={24} className="mx-auto" />
                    <span className="block font-bold uppercase tracking-widest text-xs">Simplified Terms</span>
                  </button>
                </div>

                {/* Section 1: Overall Summary */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                    <Activity className="text-blue-500" size={20} />
                    <h3 className="text-xl font-bold uppercase tracking-wider">Overall Summary</h3>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-lg italic">
                    {analysisResult.summary}
                  </p>
                </section>

                {/* Section 2: Noticeable Symptoms */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                    <AlertTriangle className="text-amber-500" size={20} />
                    <h3 className="text-xl font-bold uppercase tracking-wider">Noticeable Symptoms</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {analysisResult.noticeableSymptoms.map((s, i) => (
                      <div key={i} className="flex items-center gap-3 bg-slate-800/50 p-4 rounded-xl border border-slate-700">
                        <div className="w-2 h-2 bg-amber-500 rounded-full shrink-0" />
                        <span className="text-slate-200">{s}</span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Section 3: Formal Parameter Table */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                    <Stethoscope className="text-indigo-500" size={20} />
                    <h3 className="text-xl font-bold uppercase tracking-wider">Detailed Observations</h3>
                  </div>
                  <div className="space-y-6">
                    {analysisResult.parameters.map((param, idx) => (
                      <div key={idx} className="bg-slate-800/30 rounded-2xl p-6 border border-slate-700/50">
                        <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
                          <div>
                            <h4 className="text-lg font-bold text-white">{param.name}</h4>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-2xl font-display font-black text-blue-400">
                                {param.value}
                              </span>
                              <span className="text-sm font-medium text-slate-500">{param.unit}</span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            <div className={cn(
                              "px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider border",
                              param.severity === 'Normal' ? "severity-normal" : 
                              param.severity === 'Moderate' ? "severity-moderate" : "severity-critical"
                            )}>
                              {param.severity}
                            </div>
                            <span className="text-xs text-slate-500">Ref: {param.referenceRange}</span>
                          </div>
                        </div>

                        <div className="bg-black/40 p-4 rounded-xl relative border border-slate-800">
                          <button 
                            onClick={() => speakText(showSimplified ? param.simplifiedExplanation : param.medicalExplanation)}
                            className="absolute top-4 right-4 p-2 text-slate-500 hover:text-blue-400 hover:bg-slate-700 rounded-lg transition-all"
                          >
                            <Volume2 size={18} />
                          </button>
                          <p className="text-slate-300 leading-relaxed pr-10">
                            {showSimplified ? param.simplifiedExplanation : param.medicalExplanation}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Section 4: Lifestyle & Recommendations */}
                <section className="space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
                    <CheckCircle2 className="text-emerald-500" size={20} />
                    <h3 className="text-xl font-bold uppercase tracking-wider">Recommendations</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Lifestyle Adjustments</h4>
                      <ul className="space-y-2">
                        {analysisResult.lifestyleSuggestions.map((s, i) => (
                          <li key={i} className="flex gap-3 text-sm text-slate-300">
                            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shrink-0 mt-1.5" />
                            {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-amber-900/10 border border-amber-900/30 p-4 rounded-xl">
                      <p className="text-xs text-amber-200 leading-relaxed italic">
                        <strong>Disclaimer:</strong> This report is AI-generated for educational purposes. It does not constitute a medical diagnosis. Please present this report to your doctor for professional evaluation.
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="max-w-4xl mx-auto space-y-8"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <button onClick={() => setView('landing')} className="p-2 hover:bg-slate-800 rounded-full">
                    <ArrowLeft size={20} />
                  </button>
                  <h2 className="text-2xl font-display font-bold">Report History</h2>
                </div>
              </div>

              {history.length === 0 ? (
                <div className="text-center py-20 medical-card">
                  <History size={48} className="mx-auto text-slate-700 mb-4" />
                  <p className="text-slate-500">No reports analyzed yet.</p>
                  <button 
                    onClick={() => setView('login')}
                    className="mt-4 text-blue-400 font-bold hover:underline"
                  >
                    Analyze your first report
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {history.map((item) => (
                    <div key={item.id} className="medical-card p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-900/20 rounded-xl flex items-center justify-center text-blue-400">
                          <Calendar size={24} />
                        </div>
                        <div>
                          <h4 className="font-bold text-white">{item.userName}'s Report</h4>
                          <p className="text-sm text-slate-500">
                            {format(new Date(item.reportDate), 'PPP p')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button 
                          onClick={() => {
                            const result = JSON.parse(item.analysisJson);
                            setAnalysisResult(result);
                            setUserDetails({
                              name: item.userName,
                              age: item.userAge,
                              gender: item.userGender
                            });
                            setView('analysis');
                          }}
                          className="flex-grow sm:flex-grow-0 px-4 py-2 bg-blue-900/20 text-blue-400 rounded-xl font-bold hover:bg-blue-900/40 transition-colors border border-blue-900/50"
                        >
                          View Analysis
                        </button>
                        <button 
                          onClick={() => deleteHistoryItem(item.id)}
                          className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-900/20 rounded-xl transition-all"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-blue-900/50 py-8">
        <div className="max-w-7xl mx-auto px-4 text-center space-y-4">
          <div className="flex items-center justify-center gap-2 text-slate-500">
            <Stethoscope size={16} />
            <span className="text-sm font-medium">Smart Health Lens</span>
          </div>
          <p className="text-xs text-slate-500 max-w-2xl mx-auto">
            &copy; {new Date().getFullYear()} Smart Health Lens. All rights reserved. 
            This application uses advanced AI to analyze medical data. 
            Always consult a doctor for medical decisions.
          </p>
        </div>
      </footer>
    </div>
  );
}
