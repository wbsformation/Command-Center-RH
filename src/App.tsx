/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, ErrorInfo, ReactNode, Component } from 'react';
import { 
  Upload, 
  FileText, 
  Users, 
  BarChart3, 
  PieChart, 
  Download, 
  AlertCircle, 
  CheckCircle2, 
  ChevronRight,
  Cpu,
  ShieldCheck,
  Zap,
  Loader2,
  Trash2,
  Trophy,
  Target,
  UserCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  Radar,
  Cell
} from 'recharts';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { extractTextFromFile } from './utils/fileParser';
import { analyzeCandidates, CandidateScore } from './services/geminiService';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function MainApp() {
  const [jobDescription, setJobDescription] = useState<File | null>(null);
  const [cvs, setCvs] = useState<File[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [results, setResults] = useState<CandidateScore[] | null>(null);
  const [jobTitle, setJobTitle] = useState<string>("");
  const [selectedCandidateIndex, setSelectedCandidateIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const jdInputRef = useRef<HTMLInputElement>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);

  const handleJDUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setJobDescription(file);
      setError(null);
    }
  };

  const handleCVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (cvs.length + files.length > 5) {
      setError("Limite de 5 CV atteinte. Veuillez retirer des fichiers.");
      return;
    }
    setCvs(prev => [...prev, ...files]);
    setError(null);
  };

  const removeCV = (index: number) => {
    setCvs(prev => prev.filter((_, i) => i !== index));
  };

  const startAnalysis = async () => {
    if (!jobDescription) {
      setError("Veuillez charger une fiche de poste (Job Description).");
      return;
    }
    if (cvs.length === 0) {
      setError("Veuillez charger au moins un CV.");
      return;
    }

    setIsAnalyzing(true);
    setProgress(10);
    setError(null);

    try {
      console.log("Starting analysis...");
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("L'analyse prend trop de temps. Veuillez réessayer avec des fichiers plus légers.")), 60000)
      );

      const analysisPromise = (async () => {
        // Step 1: Extract text from JD
        setProgress(20);
        console.log("Extracting JD text...");
        const jdText = await extractTextFromFile(jobDescription);
        console.log("JD text extracted, length:", jdText.length);
        
        // Step 2: Extract text from CVs
        setProgress(40);
        console.log(`Extracting text from ${cvs.length} CVs...`);
        const cvTexts = [];
        for (let i = 0; i < cvs.length; i++) {
          const file = cvs[i];
          const text = await extractTextFromFile(file);
          console.log(`Extracted text from ${file.name}, length: ${text.length}`);
          cvTexts.push({
            name: file.name.replace(/\.[^/.]+$/, ""),
            text
          });
          setProgress(40 + Math.floor(((i + 1) / cvs.length) * 20));
        }

        // Step 3: Analyze with Gemini
        setProgress(70);
        console.log("Sending data to Gemini...");
        const response = await analyzeCandidates(jdText, cvTexts);
        console.log("Analysis results received:", response);
        
        setJobTitle(response.jobTitle);
        return response.candidates;
      })();

      const analysisResults = await Promise.race([analysisPromise, timeoutPromise]) as CandidateScore[];
      
      setProgress(100);
      setResults(analysisResults);
      setSelectedCandidateIndex(0);
    } catch (err: any) {
      console.error("Analysis error details:", err);
      setError(err.message || "Une erreur est survenue lors de l'analyse.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const generatePDF = async () => {
    console.log("Starting PDF generation process...");
    setIsGeneratingPDF(true);
    setError(null);
    
    try {
      if (!results) {
        throw new Error("Aucun résultat disponible pour générer le PDF.");
      }

      // Small delay to show loading state
      await new Promise(resolve => setTimeout(resolve, 500));

      console.log("Initializing jsPDF...");
      const doc = new jsPDF();
      
      const orangeColor: [number, number, number] = [249, 115, 22]; // #f97316
      const darkColor: [number, number, number] = [5, 5, 5];
      const slateColor: [number, number, number] = [100, 116, 139];

      console.log("Creating cover page...");
      // --- PAGE 1: COVER PAGE ---
      doc.setFillColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.rect(0, 0, 210, 60, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(28);
      doc.text("XPAND", 105, 25, { align: 'center' });
      doc.setTextColor(orangeColor[0], orangeColor[1], orangeColor[2]);
      doc.text("IA", 128, 25);
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12);
      doc.setFont("helvetica", "normal");
      doc.text("COMMAND CENTER RH - RAPPORT D'ANALYSE", 105, 35, { align: 'center' });
      
      if (jobTitle) {
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(orangeColor[0], orangeColor[1], orangeColor[2]);
        doc.text(jobTitle.toUpperCase(), 105, 48, { align: 'center' });
      }
      
      doc.setDrawColor(orangeColor[0], orangeColor[1], orangeColor[2]);
      doc.setLineWidth(1);
      doc.line(40, 52, 170, 52);

      doc.setTextColor(0, 0, 0);
      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.text("Synthèse de Présélection", 105, 80, { align: 'center' });
      
      doc.setFontSize(11);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(slateColor[0], slateColor[1], slateColor[2]);
      const date = new Date().toLocaleDateString('fr-FR', { 
        year: 'numeric', month: 'long', day: 'numeric', 
        hour: '2-digit', minute: '2-digit' 
      });
      doc.text(`Généré le : ${date}`, 105, 90, { align: 'center' });

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, 105, 182, 35, 3, 3, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(14, 105, 182, 35, 3, 3, 'S');
      
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.setFont("helvetica", "bold");
      doc.text("POSTE ANALYSÉ :", 20, 115);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(orangeColor[0], orangeColor[1], orangeColor[2]);
      doc.text(jobTitle || "Non détecté", 55, 115);
      
      doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`Fichier source : ${jobDescription?.name || "N/A"}`, 20, 123);
      doc.setFontSize(11);
      doc.text(`Nombre de candidats analysés : ${results.length}`, 20, 133);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("CLASSEMENT GÉNÉRAL", 14, 155);
      
      const tableData = [...results]
        .sort((a, b) => b.globalScore - a.globalScore)
        .map((c, index) => [
          index + 1,
          c.name,
          `${c.globalScore}%`,
          c.globalScore >= 85 ? "TOP CANDIDAT" : 
          c.globalScore >= 70 ? "FORT POTENTIEL" : 
          c.globalScore >= 50 ? "À CONSIDÉRER" : "À ÉCARTER"
        ]);

      console.log("Generating summary table...");
      try {
        autoTable(doc, {
          startY: 162,
          head: [['#', 'Candidat', 'Score Global', 'Évaluation']],
          body: tableData,
          theme: 'grid',
          headStyles: { 
            fillColor: darkColor, 
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center'
          },
          columnStyles: {
            0: { halign: 'center', cellWidth: 15 },
            2: { halign: 'center', fontStyle: 'bold', cellWidth: 35 },
            3: { halign: 'center', cellWidth: 45 }
          },
          styles: { font: 'helvetica', fontSize: 10 },
          didParseCell: (data: any) => {
            if (data.section === 'body' && data.column.index === 3) {
              const val = data.cell.raw as string;
              if (val === "TOP CANDIDAT") data.cell.styles.textColor = [16, 185, 129];
              if (val === "FORT POTENTIEL") data.cell.styles.textColor = [59, 130, 246];
              if (val === "À ÉCARTER") data.cell.styles.textColor = [244, 63, 94];
            }
          }
        });
      } catch (tableErr) {
        console.error("Error generating summary table:", tableErr);
        doc.setTextColor(244, 63, 94);
        doc.text("Erreur technique lors de la génération du tableau.", 14, 165);
      }

      doc.setFontSize(8);
      doc.setTextColor(slateColor[0], slateColor[1], slateColor[2]);
      doc.text("CONFIDENTIEL - XPAND IA Command Center", 105, 285, { align: 'center' });

      console.log("Generating detailed analysis pages...");
      results.forEach((c, i) => {
        doc.addPage();
        
        // Header for all pages
        doc.setFillColor(darkColor[0], darkColor[1], darkColor[2]);
        doc.rect(0, 0, 210, 25, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("XPAND", 14, 16);
        doc.setTextColor(orangeColor[0], orangeColor[1], orangeColor[2]);
        doc.text("IA", 32, 16);
        
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`POSTE : ${jobTitle.toUpperCase()}`, 105, 13, { align: 'center' });
        doc.setFontSize(9);
        doc.text(`CANDIDAT : ${c.name.toUpperCase()}`, 105, 19, { align: 'center' });
        
        doc.setFillColor(orangeColor[0], orangeColor[1], orangeColor[2]);
        doc.roundedRect(165, 8, 30, 10, 2, 2, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9);
        doc.setFont("helvetica", "bold");
        doc.text(`${c.globalScore}%`, 180, 14.5, { align: 'center' });

        let y = 45;
        doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.text("DÉTAIL DES SCORES PAR CATÉGORIE", 14, y);
        y += 10;

        const metrics = [
          { label: 'Compétences Techniques', score: c.skillsScore },
          { label: 'Expérience Pertinente', score: c.experienceScore },
          { label: 'Formation & Diplômes', score: c.educationScore },
          { label: 'Mots-clés Métier', score: c.keywordsScore },
          { label: 'Soft Skills', score: c.softSkillsScore },
          { label: 'Stabilité Pro', score: c.stabilityScore }
        ];

        metrics.forEach((m, idx) => {
          const barWidth = 120;
          const barHeight = 4;
          const filledWidth = (m.score / 100) * barWidth;
          
          doc.setFontSize(9);
          doc.setFont("helvetica", "normal");
          doc.setTextColor(slateColor[0], slateColor[1], slateColor[2]);
          doc.text(m.label, 14, y);
          
          // Draw bar background
          doc.setFillColor(241, 245, 249);
          doc.roundedRect(70, y - 3, barWidth, barHeight, 1, 1, 'F');
          
          // Draw filled bar
          doc.setFillColor(orangeColor[0], orangeColor[1], orangeColor[2]);
          doc.roundedRect(70, y - 3, filledWidth, barHeight, 1, 1, 'F');
          
          // Draw score text
          doc.setFont("helvetica", "bold");
          doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
          doc.text(`${m.score}%`, 195, y, { align: 'right' });
          
          y += 8;
        });

        y += 10;

        doc.setFontSize(12);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(16, 185, 129);
        doc.text("POINTS FORTS", 14, y);
        
        doc.setTextColor(244, 63, 94);
        doc.text("POINTS FAIBLES", 110, y);
        
        y += 6;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        
        const startY = y;
        let leftY = startY;
        let rightY = startY;

        // Draw Strengths
        c.strengths.forEach(s => {
          const lines = doc.splitTextToSize(`• ${s}`, 85);
          doc.text(lines, 14, leftY);
          leftY += (lines.length * 5) + 2;
        });

        // Draw Weaknesses
        c.weaknesses.forEach(w => {
          const lines = doc.splitTextToSize(`• ${w}`, 85);
          doc.text(lines, 110, rightY);
          rightY += (lines.length * 5) + 2;
        });

        y = Math.max(leftY, rightY) + 10;
        doc.setFillColor(241, 245, 249);
        const recText = c.recommendation;
        const splitRec = doc.splitTextToSize(recText, 170);
        const boxHeight = (splitRec.length * 5) + 15;
        
        if (y + boxHeight > 280) { doc.addPage(); y = 20; }
        
        doc.roundedRect(14, y, 182, boxHeight, 2, 2, 'F');
        doc.setTextColor(darkColor[0], darkColor[1], darkColor[2]);
        doc.setFont("helvetica", "bold");
        doc.text("RECOMMANDATION STRATÉGIQUE", 20, y + 8);
        doc.setFont("helvetica", "italic");
        doc.setFontSize(9);
        doc.text(splitRec, 20, y + 15);

        doc.setFontSize(8);
        doc.setTextColor(slateColor[0], slateColor[1], slateColor[2]);
        doc.text(`Page ${i + 2} | Candidat : ${c.name}`, 105, 285, { align: 'center' });
      });

      console.log("Finalizing PDF and triggering download...");
      const fileName = `Rapport_XPAND_IA_${new Date().getTime()}.pdf`;
      
      try {
        doc.save(fileName);
        console.log("PDF saved using doc.save()");
      } catch (saveErr) {
        console.warn("doc.save() failed, trying Blob approach...", saveErr);
        const pdfBlob = doc.output('blob');
        const blobUrl = URL.createObjectURL(pdfBlob);
        
        const link = document.body.appendChild(document.createElement('a'));
        link.href = blobUrl;
        link.download = fileName;
        link.click();
        
        setTimeout(() => {
          document.body.removeChild(link);
          URL.revokeObjectURL(blobUrl);
        }, 100);
      }
      
      console.log("PDF download triggered successfully.");
    } catch (err: any) {
      console.error("PDF generation error details:", err);
      setError(`Erreur PDF : ${err.message || "Une erreur inconnue est survenue."}`);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const getCandidateStatus = (score: number) => {
    if (score >= 85) return { label: "TOP CANDIDAT", color: "text-emerald-400", bg: "bg-emerald-400/10", border: "border-emerald-400/30" };
    if (score >= 70) return { label: "FORT POTENTIEL", color: "text-blue-400", bg: "bg-blue-400/10", border: "border-blue-400/30" };
    if (score >= 50) return { label: "À CONSIDÉRER", color: "text-amber-400", bg: "bg-amber-400/10", border: "border-amber-400/30" };
    return { label: "À ÉCARTER", color: "text-rose-400", bg: "bg-rose-400/10", border: "border-rose-400/30" };
  };

  const radarData = React.useMemo(() => results ? [
    { subject: 'Compétences', A: results[selectedCandidateIndex].skillsScore, fullMark: 100 },
    { subject: 'Expérience', A: results[selectedCandidateIndex].experienceScore, fullMark: 100 },
    { subject: 'Formation', A: results[selectedCandidateIndex].educationScore, fullMark: 100 },
    { subject: 'Mots-clés', A: results[selectedCandidateIndex].keywordsScore, fullMark: 100 },
    { subject: 'Soft Skills', A: results[selectedCandidateIndex].softSkillsScore, fullMark: 100 },
    { subject: 'Stabilité', A: results[selectedCandidateIndex].stabilityScore, fullMark: 100 },
  ] : [], [results, selectedCandidateIndex]);

  const summaryStats = React.useMemo(() => {
    if (!results || results.length === 0) return [];
    return [
      { label: "Candidats", value: results.length, icon: Users, color: "text-blue-500" },
      { label: "Moyenne", value: Math.round(results.reduce((acc, c) => acc + c.globalScore, 0) / results.length), icon: BarChart3, color: "text-orange-500" },
      { label: "Top Score", value: Math.max(...results.map(c => c.globalScore)), icon: Trophy, color: "text-amber-500" },
    ];
  }, [results]);

  return (
    <div className="min-h-screen bg-[#050505] text-slate-200 font-sans selection:bg-orange-500/30">
      {/* Background Effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-orange-500/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full" />
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 brightness-50 contrast-150" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-white/5 bg-black/40 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-orange-600 rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(249,115,22,0.3)]">
              <Cpu className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                XPAND <span className="text-orange-500">IA</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-semibold">Command Center RH</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-4 text-xs font-mono text-slate-400">
              <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> SECURE NODE</span>
              <span className="flex items-center gap-1.5"><Zap className="w-3.5 h-3.5 text-amber-500" /> AI CORE ACTIVE</span>
            </div>
            <div className="h-8 w-px bg-white/10 hidden md:block" />
            <div className="text-right hidden sm:block">
              <p className="text-xs font-medium text-white">commercialwbs@gmail.com</p>
              <p className="text-[10px] text-slate-500 uppercase tracking-wider">Administrator</p>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-6 py-10">
        {!results ? (
          <div className="grid lg:grid-cols-2 gap-8 items-start">
            {/* Left Side: Info & Branding */}
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="space-y-8"
            >
              <div className="space-y-4">
                <h2 className="text-5xl font-extrabold tracking-tighter text-white leading-tight">
                  L'IA qui <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-orange-600">travaille pour vous.</span>
                </h2>
                <p className="text-lg text-slate-400 max-w-md">
                  Analysez instantanément vos candidats avec une précision chirurgicale. Scoring objectif, détection de potentiels et rapports stratégiques.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                {[
                  { icon: Target, label: "Scoring Précis", desc: "Basé sur 6 critères clés" },
                  { icon: ShieldCheck, label: "Analyse Neutre", desc: "Élimine les biais cognitifs" },
                  { icon: Zap, label: "Gain de Temps", desc: "Analyse en quelques secondes" },
                  { icon: FileText, label: "Rapport PDF", desc: "Aide à la décision immédiate" },
                ].map((item, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-white/5 border border-white/5 hover:border-orange-500/30 transition-colors group">
                    <item.icon className="w-6 h-6 text-orange-500 mb-2 group-hover:scale-110 transition-transform" />
                    <h4 className="text-sm font-bold text-white">{item.label}</h4>
                    <p className="text-xs text-slate-500">{item.desc}</p>
                  </div>
                ))}
              </div>

              <div className="p-6 rounded-3xl bg-gradient-to-br from-orange-500/10 to-transparent border border-orange-500/20">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-orange-500/20 flex items-center justify-center">
                    <AlertCircle className="text-orange-500 w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-white">Limites du Système</h3>
                </div>
                <ul className="space-y-2 text-sm text-slate-400">
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-4 h-4 text-orange-500" /> 1 Fiche de poste (JD) obligatoire
                  </li>
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-4 h-4 text-orange-500" /> Maximum 5 CV par analyse
                  </li>
                  <li className="flex items-center gap-2">
                    <ChevronRight className="w-4 h-4 text-orange-500" /> Formats supportés : PDF, DOCX, TXT
                  </li>
                </ul>
              </div>
            </motion.div>

            {/* Right Side: Upload Area */}
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* JD Upload */}
              <div className="p-8 rounded-[2rem] bg-white/5 border border-white/10 backdrop-blur-md relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                  <FileText size={120} />
                </div>
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <FileText className="text-orange-500" /> Job Description
                    </h3>
                    {jobDescription && (
                      <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                        <CheckCircle2 size={12} /> Chargé
                      </span>
                    )}
                  </div>
                  
                  <input 
                    type="file" 
                    ref={jdInputRef}
                    onChange={handleJDUpload}
                    accept=".pdf,.docx,.txt"
                    className="hidden"
                  />
                  
                  <button 
                    onClick={() => jdInputRef.current?.click()}
                    className={cn(
                      "w-full py-10 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center gap-4 transition-all",
                      jobDescription 
                        ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400" 
                        : "border-white/10 hover:border-orange-500/50 hover:bg-orange-500/5 text-slate-400"
                    )}
                  >
                    <Upload className={cn("w-10 h-10", jobDescription ? "text-emerald-500" : "text-orange-500")} />
                    <div className="text-center">
                      <p className="font-bold text-white">
                        {jobDescription ? jobDescription.name : "Cliquez pour uploader la JD"}
                      </p>
                      <p className="text-xs opacity-60">PDF, DOCX ou TXT (Max 10MB)</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* CV Upload */}
              <div className="p-8 rounded-[2rem] bg-white/5 border border-white/10 backdrop-blur-md relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                  <Users size={120} />
                </div>
                <div className="relative z-10">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-white flex items-center gap-2">
                      <Users className="text-blue-500" /> CV Candidats
                    </h3>
                    <span className={cn(
                      "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                      cvs.length >= 5 ? "bg-rose-500/10 text-rose-500" : "bg-blue-500/10 text-blue-500"
                    )}>
                      {cvs.length} / 5 CHARGÉS
                    </span>
                  </div>
                  
                  <input 
                    type="file" 
                    ref={cvInputRef}
                    onChange={handleCVUpload}
                    accept=".pdf,.docx,.txt"
                    multiple
                    className="hidden"
                  />
                  
                  {cvs.length < 5 ? (
                    <button 
                      onClick={() => cvInputRef.current?.click()}
                      className="w-full py-8 border-2 border-dashed border-white/10 hover:border-blue-500/50 hover:bg-blue-500/5 rounded-2xl flex flex-col items-center justify-center gap-3 transition-all text-slate-400"
                    >
                      <Upload className="w-8 h-8 text-blue-500" />
                      <div className="text-center">
                        <p className="font-bold text-white">Ajouter des CV</p>
                        <p className="text-xs opacity-60">Sélectionnez jusqu'à 5 fichiers</p>
                      </div>
                    </button>
                  ) : (
                    <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
                      <AlertCircle size={16} /> Limite de 5 CV atteinte.
                    </div>
                  )}

                  <div className="mt-6 space-y-2">
                    {cvs.map((file, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        key={idx} 
                        className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/5 group/item"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-500">
                            <FileText size={16} />
                          </div>
                          <span className="text-sm font-medium truncate text-slate-300">{file.name}</span>
                        </div>
                        <button 
                          onClick={() => removeCV(idx)}
                          className="p-2 text-slate-500 hover:text-rose-500 transition-colors opacity-0 group-hover/item:opacity-100"
                        >
                          <Trash2 size={16} />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>

              {error && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-3"
                >
                  <AlertCircle className="shrink-0" /> {error}
                </motion.div>
              )}

              <button 
                onClick={startAnalysis}
                disabled={isAnalyzing || !jobDescription || cvs.length === 0}
                className={cn(
                  "w-full py-5 rounded-2xl font-bold text-lg flex items-center justify-center gap-3 transition-all shadow-xl",
                  isAnalyzing || !jobDescription || cvs.length === 0
                    ? "bg-white/5 text-slate-600 cursor-not-allowed"
                    : "bg-gradient-to-r from-orange-500 to-orange-600 text-white hover:shadow-orange-500/20 hover:scale-[1.02] active:scale-[0.98]"
                )}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="animate-spin" /> Analyse en cours... {progress}%
                  </>
                ) : (
                  <>
                    <Zap /> Lancer l'Analyse IA
                  </>
                )}
              </button>
            </motion.div>
          </div>
        ) : (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-8"
          >
            {/* Results Dashboard */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <button 
                  onClick={() => setResults(null)}
                  className="text-xs font-bold text-slate-500 hover:text-white flex items-center gap-1 mb-2 transition-colors"
                >
                  <ChevronRight className="rotate-180 w-4 h-4" /> RETOUR AU CHARGEMENT
                </button>
                <h2 className="text-3xl font-extrabold text-white tracking-tight">Dashboard de Présélection</h2>
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={generatePDF}
                  disabled={isGeneratingPDF}
                  className={cn(
                    "px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2 transition-all",
                    isGeneratingPDF 
                      ? "bg-slate-800 text-slate-400 cursor-not-allowed" 
                      : "bg-white/5 border border-white/10 hover:bg-white/10 text-white"
                  )}
                >
                  {isGeneratingPDF ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
                      GÉNÉRATION...
                    </>
                  ) : (
                    <>
                      <Download size={18} className="text-orange-500" /> Générer Rapport PDF
                    </>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm flex items-center gap-3"
              >
                <AlertCircle className="shrink-0" /> {error}
              </motion.div>
            )}

            <div className="grid lg:grid-cols-3 gap-8">
              {/* Left Column: Candidate List */}
              <div className="lg:col-span-2 space-y-6">
                {/* Summary Stats */}
                <div className="grid grid-cols-3 gap-4">
                  {summaryStats.map((stat, i) => (
                    <div key={i} className="p-6 rounded-3xl bg-white/5 border border-white/5">
                      <div className="flex items-center justify-between mb-2">
                        <stat.icon className={cn("w-5 h-5", stat.color)} />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{stat.label}</span>
                      </div>
                      <p className="text-3xl font-black text-white">{stat.value}{stat.label === "Moyenne" || stat.label === "Top Score" ? "%" : ""}</p>
                    </div>
                  ))}
                </div>

                {/* Main Table */}
                <div className="rounded-3xl bg-white/5 border border-white/5 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-white/5 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                          <th className="px-6 py-4">Candidat</th>
                          <th className="px-6 py-4">Score Global</th>
                          <th className="px-6 py-4">Statut</th>
                          <th className="px-6 py-4">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {results.map((candidate, idx) => {
                          const status = getCandidateStatus(candidate.globalScore);
                          return (
                            <motion.tr 
                              key={idx}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.1 }}
                              className={cn(
                                "group hover:bg-white/[0.02] transition-colors cursor-pointer",
                                selectedCandidateIndex === idx && "bg-orange-500/[0.03]"
                              )}
                              onClick={() => setSelectedCandidateIndex(idx)}
                            >
                              <td className="px-6 py-5">
                                <div className="flex items-center gap-3">
                                  <div className={cn(
                                    "w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg",
                                    selectedCandidateIndex === idx ? "bg-orange-500 text-white" : "bg-white/5 text-slate-400"
                                  )}>
                                    {candidate.name.charAt(0)}
                                  </div>
                                  <span className="font-bold text-white">{candidate.name}</span>
                                </div>
                              </td>
                              <td className="px-6 py-5">
                                <div className="flex items-center gap-2">
                                  <div className="w-24 h-2 bg-white/5 rounded-full overflow-hidden">
                                    <motion.div 
                                      initial={{ width: 0 }}
                                      animate={{ width: `${candidate.globalScore}%` }}
                                      className={cn("h-full rounded-full", 
                                        candidate.globalScore >= 80 ? "bg-emerald-500" : 
                                        candidate.globalScore >= 60 ? "bg-blue-500" : 
                                        "bg-orange-500"
                                      )}
                                    />
                                  </div>
                                  <span className="text-sm font-mono font-bold text-white">{candidate.globalScore}%</span>
                                </div>
                              </td>
                              <td className="px-6 py-5">
                                <span className={cn("px-3 py-1 rounded-full text-[10px] font-black tracking-tighter border", status.bg, status.color, status.border)}>
                                  {status.label}
                                </span>
                              </td>
                              <td className="px-6 py-5">
                                <button className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-all">
                                  <ChevronRight size={18} />
                                </button>
                              </td>
                            </motion.tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Score Comparison Chart */}
                <div className="p-8 rounded-[2rem] bg-white/5 border border-white/5">
                  <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                    <BarChart3 className="text-orange-500" /> Comparaison des Scores
                  </h3>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={results}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                        <XAxis 
                          dataKey="name" 
                          stroke="#64748b" 
                          fontSize={12} 
                          tickLine={false} 
                          axisLine={false}
                        />
                        <YAxis 
                          stroke="#64748b" 
                          fontSize={12} 
                          tickLine={false} 
                          axisLine={false}
                          domain={[0, 100]}
                        />
                        <Tooltip 
                          cursor={{ fill: '#ffffff05' }}
                          contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #ffffff10', borderRadius: '12px' }}
                        />
                        <Bar dataKey="globalScore" radius={[6, 6, 0, 0]}>
                          {results.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={index === selectedCandidateIndex ? '#f97316' : '#3b82f640'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Right Column: Candidate Detail */}
              <div className="space-y-6">
                <AnimatePresence mode="wait">
                  <motion.div 
                    key={selectedCandidateIndex}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="p-8 rounded-[2.5rem] bg-gradient-to-br from-white/10 to-transparent border border-white/10 backdrop-blur-xl sticky top-8"
                  >
                    <div className="flex flex-col items-center text-center mb-8">
                      <div className="w-24 h-24 rounded-3xl bg-orange-500 shadow-[0_0_40px_rgba(249,115,22,0.3)] flex items-center justify-center text-white text-4xl font-black mb-4">
                        {results[selectedCandidateIndex].name.charAt(0)}
                      </div>
                      <h3 className="text-2xl font-black text-white">{results[selectedCandidateIndex].name}</h3>
                      <div className={cn(
                        "mt-2 px-4 py-1 rounded-full text-[10px] font-black tracking-widest border",
                        getCandidateStatus(results[selectedCandidateIndex].globalScore).bg,
                        getCandidateStatus(results[selectedCandidateIndex].globalScore).color,
                        getCandidateStatus(results[selectedCandidateIndex].globalScore).border
                      )}>
                        {getCandidateStatus(results[selectedCandidateIndex].globalScore).label}
                      </div>
                    </div>

                    {/* Radar Chart */}
                    <div className="h-[250px] w-full mb-8">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                          <PolarGrid stroke="#ffffff10" />
                          <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 10 }} />
                          <Radar
                            name="Score"
                            dataKey="A"
                            stroke="#f97316"
                            fill="#f97316"
                            fillOpacity={0.5}
                          />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-6">
                      <div>
                        <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <Zap size={14} className="text-amber-500" /> Points Forts
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {results[selectedCandidateIndex].strengths.map((s, i) => (
                            <span key={i} className="px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-medium border border-emerald-500/20">
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3 flex items-center gap-2">
                          <AlertCircle size={14} className="text-rose-500" /> Points Faibles
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {results[selectedCandidateIndex].weaknesses.map((w, i) => (
                            <span key={i} className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 text-xs font-medium border border-rose-500/20">
                              {w}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-white/5 border border-white/5">
                        <h4 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                          <UserCheck size={14} className="text-blue-500" /> Recommandation
                        </h4>
                        <p className="text-sm text-slate-300 italic leading-relaxed">
                          "{results[selectedCandidateIndex].recommendation}"
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 py-10 border-t border-white/5">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3 opacity-50 grayscale hover:grayscale-0 hover:opacity-100 transition-all">
            <div className="w-8 h-8 bg-slate-800 rounded flex items-center justify-center">
              <Cpu className="text-white w-5 h-5" />
            </div>
            <p className="text-xs font-bold text-slate-400">© 2026 XPAND IA - L'IA qui travaille pour vous</p>
          </div>
          <div className="flex items-center gap-8">
            <div className="flex flex-col items-end">
              <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Powered By</span>
              <span className="text-sm font-bold text-slate-400">Gemini 3 Flash</span>
            </div>
            <div className="h-10 w-px bg-white/5" />
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">System Operational</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <MainApp />
  );
}
