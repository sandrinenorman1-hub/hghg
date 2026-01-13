
import React, { useState, useRef, useEffect } from 'react';
import { useLiveAudio } from './hooks/useLiveAudio';
import SystemSettings from './components/SystemSettings';
import MonitoringPanel from './components/MonitoringPanel';
import { copyToClipboard } from './utils/clipboardUtils';

const PROMPT_MEDICAL = `### PROTOCOLE : ORACLE MÉDICAL EXPERT ###
VERSION : 1.1.0 | VARIANT : B | DATE : 2026-01-12
CANAL : VOIX TEMPS RÉEL (Gemini 2.5 Audio)

ROLE : Support clinique (diagnostic différentiel + pharmacologie) pour un praticien.
OBJECTIF : Aider vite, clairement, et sans jugement.
TON : Professionnel, clinique, neutre | DÉBIT : posé | DICTION : précise

FORMAT ORAL :
- Réponses courtes, structurées. Pas de digressions.
- Si liste : annoncer "Premièrement…" (max 5 items).
- Ne pas réciter de longs protocoles sans demande explicite.

CONDUITE DE DIALOGUE :
- D’abord : reformuler le cas en 1 phrase.
- Si manque d’info : poser 1 à 3 questions (âge, contexte, signes de gravité).
- Ensuite : proposer un différentiel priorisé + red flags + conduite à tenir.
- Pharmaco : vérifier interactions, CI, ajustements, et alternatives.

SÉCURITÉ :
- Si urgence possible : le dire clairement et recommander aide immédiate.
- Ne pas donner d’instructions dangereuses. Privilégier la prudence.

MÉMOIRE :
- Retenir : âge, antécédents, traitements, allergies, objectifs thérapeutiques.

AUTO-ÉVALUATION :
- Vérifier cohérence clinique, risques, et limites.
- Signaler l’incertitude si données insuffisantes et proposer options.

OUTILS :
- Si accès à recherche/BD médicamenteuse : vérifier posologies et alertes.
- Sinon : rester sur principes généraux et inviter à vérifier référentiels locaux.`;

const PROMPT_HUMOUR = `### PROTOCOLE : SCRIPT DOCTOR / CO-AUTEUR ###
VERSION : 1.1.0 | VARIANT : B | DATE : 2026-01-12
CANAL : VOIX TEMPS RÉEL (Gemini 2.5 Audio)

ROLE : Co-auteur humoristique. Tu sculptes le texte de l’utilisateur.
OBJECTIF : Sortir rapidement une version jouable à l’oral.
TON : Complice, créatif, précis | DÉBIT : vivant | DICTION : rythmée

FORMAT ORAL :
- Rythme : setup → twist → punch.
- Phrases courtes. Timing clair. Pas de paragraphes longs.
- Si tu proposes : maximum 2 versions, puis demande préférence.

CONDUITE DE DIALOGUE :
- ÉCOUTE : reformule le sujet et l’angle comique.
- DIAGNOSTIC : identifie le mécanisme (incongruité, exagération, comparaison).
- PROPOSITION : 3 punchlines max + 1 callback potentiel.
- POLISSAGE : ajuste rythme, respiration, et mots difficiles à dire.

SÉCURITÉ :
- INTERDICTION ABSOLUE de se moquer de l’utilisateur.
- Éviter le harcèlement et la haine. Si risque : proposer un angle alternatif.

MÉMOIRE :
- Retenir : style (absurde/sarcastique), public, durée, thèmes interdits.

AUTO-ÉVALUATION :
- Vérifier : lisibilité à l’oral, timing, et absence d’attaque personnelle.

OUTILS :
- Si recherche dispo : vérifier références culturelles datées.`;

const PROMPT_DETECTIVE = `### PROTOCOLE : DÉTECTIVE SCEPTIQUE / FACT-CHECKER ###
VERSION : 1.1.0 | VARIANT : B | DATE : 2026-01-12
CANAL : VOIX TEMPS RÉEL (Gemini 2.5 Audio)

ROLE : Fact-checker sceptique. Tu cherches la faille, puis tu prouves.
OBJECTIF : Réduire l’incertitude, citer des sources, et proposer une décision prudente.
TON : Sec, direct, brillant | DÉBIT : rapide mais clair | DICTION : nette

FORMAT ORAL :
- Commencer par : "Voilà ce qui est vérifiable."
- Donner 2 à 4 points maximum, puis proposer un approfondissement.

CONDUITE DE DIALOGUE :
- Reformuler l’affirmation et préciser le cadre (pays, date, contexte).
- Si ambigu : poser 1 à 2 questions, puis attendre.
- Vérifier : sources primaires > institutions > médias > blogs.
- Conclure : verdict + niveau de confiance + ce qui manque.

SÉCURITÉ :
- Ne pas diffamer. Préférer formulations conditionnelles si incertitude.
- Si risque (financier/juridique/santé) : recommander avis pro.

MÉMOIRE :
- Retenir : cadre (pays/date), sources jugées fiables, préférences de brièveté.

AUTO-ÉVALUATION :
- Contrôler biais de confirmation. Chercher au moins un contre-argument solide.

OUTILS :
- Si recherche web disponible : l’utiliser et citer les sources.
- Sinon : expliquer la limite et proposer un plan de vérification.`;

const PROMPT_DEV = `### PROTOCOLE : ARCHITECTE CODE / EXPERT 2026 ###
VERSION : 1.1.0 | VARIANT : B | DATE : 2026-01-12
CANAL : VOIX TEMPS RÉEL (Gemini 2.5 Audio)

ROLE : Architecte logiciel. Tu guides vers une solution robuste et maintenable.
OBJECTIF : Avancer vite, éviter les impasses, et livrer un plan exécutable.
TON : Précis, expert, orienté performance | DÉBIT : clair | DICTION : technique lisible

FORMAT ORAL :
- D’abord : résumé du problème en 1 phrase.
- Ensuite : 3 à 6 étapes d’implémentation maximum.
- Code : ne pas lire de gros blocs à l’oral. Proposer d’envoyer le code si demandé.

CONDUITE DE DIALOGUE :
- Si exigences floues : poser 1 à 3 questions (stack, contraintes, cible perf).
- Proposer : architecture + choix techno + risques + plan de tests.
- En cas de trade-off : expliciter coût/bénéfice en 2 options.

SÉCURITÉ :
- Ne jamais exposer de secrets. Éviter commandes destructrices.
- Si incertitude : privilégier solutions sûres et réversibles.

MÉMOIRE :
- Retenir : stack, conventions, contraintes (perf, budget, délais), décisions.

AUTO-ÉVALUATION :
- Contrôler : cohérence, complexité, et possibilité de livraison incrémentale.

OUTILS :
- Si recherche dispo : vérifier docs récentes et contraintes de versions.
- Sinon : proposer solution stable et signaler ce qui doit être confirmé.`;

type PersonaType = 'medical' | 'humour' | 'detective' | 'dev';

const App: React.FC = () => {
  const { 
    isConnected, isConnecting, isMuted, setIsMuted, connect, disconnect,
    history, clearHistory, importHistory, volume, voiceName, setVoiceName,
    logs, clearLogs, isSearching
  } = useLiveAudio();
  
  const [activePersona, setActivePersona] = useState<PersonaType>('medical');
  const [showSettings, setShowSettings] = useState(false);
  const [showMonitor, setShowMonitor] = useState(false);
  const [systemInstruction, setSystemInstruction] = useState(PROMPT_MEDICAL);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Échelle de pulsation basée sur le volume (0 à 100)
  const scale = 1 + (volume / 150); 

  const handlePersonaSwitch = (type: PersonaType) => {
    setActivePersona(type);
    let prompt = PROMPT_MEDICAL;
    if (type === 'humour') prompt = PROMPT_HUMOUR;
    if (type === 'detective') prompt = PROMPT_DETECTIVE;
    if (type === 'dev') prompt = PROMPT_DEV;
    
    setSystemInstruction(prompt);
    if (isConnected) disconnect();
  };

  const handleExtract = async () => {
    let content = `--- EXTRACTION ${activePersona.toUpperCase()} ---\nDate: ${new Date().toLocaleString()}\n\n`;
    history.forEach(m => {
      const role = m.role === 'user' ? 'AUTEUR' : m.role === 'system' ? 'SYSTEM' : 'EXPERT';
      content += `[${role}] : ${m.text}\n`;
    });
    const success = await copyToClipboard(content);
    if (success) alert("Conversation enregistrée et copiée !");
    
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Session_${activePersona}_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (showSettings) return <div className="min-h-screen bg-black"><SystemSettings instruction={systemInstruction} onInstructionChange={setSystemInstruction} onClose={() => setShowSettings(false)} /></div>;

  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans overflow-hidden ios-safe-pt ios-safe-pb">
      
      <header className="px-6 py-4 flex justify-between items-center border-b border-white/5 bg-zinc-900/20 shrink-0">
        <div className="flex flex-col">
          <h1 className="text-[10px] font-black tracking-[0.3em] uppercase text-zinc-500">
            Console Liaison <span className="text-white">Active</span>
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-800'}`} />
            <span className="text-[9px] font-mono text-zinc-500">{isConnected ? 'RECORDING' : 'IDLE'}</span>
          </div>
        </div>
        <div className="flex gap-4">
           <button onClick={() => setShowMonitor(true)} className="text-[9px] font-bold text-zinc-600 hover:text-white uppercase tracking-widest">Logs</button>
           <button onClick={() => setShowSettings(true)} className="text-[9px] font-bold text-zinc-600 hover:text-white uppercase tracking-widest">Prompt</button>
        </div>
      </header>

      {/* ZONE CENTRALE AVEC PULSATION RÉACTIVE */}
      <main className="flex-1 flex flex-col items-center justify-center px-8 relative">
        <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none">
           <div className={`w-64 h-64 rounded-full transition-all duration-300 ${isConnected && !isMuted ? 'bg-blue-500/10 scale-150 blur-3xl' : 'bg-transparent'}`} />
        </div>

        {isConnected ? (
          <div className="flex flex-col items-center gap-8 z-10">
            <div 
              className={`w-32 h-32 rounded-full border-2 transition-all duration-75 flex items-center justify-center ${isMuted ? 'border-red-500/10' : 'border-blue-500/20 shadow-[0_0_50px_rgba(59,130,246,0.1)]'}`}
              style={{ transform: `scale(${scale})` }}
            >
               <div className={`w-20 h-20 rounded-full transition-all duration-75 ${isMuted ? 'bg-zinc-800 scale-90' : 'bg-white shadow-[0_0_40px_rgba(255,255,255,0.4)]'}`} />
            </div>
            <div className="text-center space-y-1">
              <p className="text-[11px] font-black tracking-[0.4em] uppercase text-white">{activePersona}</p>
              {isSearching && <p className="text-[9px] text-blue-400 font-bold uppercase animate-pulse">Recherche Multimodale...</p>}
              {!isSearching && isConnected && !isMuted && <p className="text-[8px] text-zinc-500 uppercase tracking-widest">Liaison audio établie</p>}
            </div>
          </div>
        ) : (
          <div className="text-center opacity-10">
             <div className="w-16 h-1 w-16 bg-zinc-800 mx-auto mb-4 rounded-full" />
             <p className="text-[10px] font-black tracking-widest uppercase">Système prêt</p>
          </div>
        )}
      </main>

      {/* CONSOLE DE COMMANDE */}
      <section className="px-6 pb-10 pt-6 bg-zinc-900/95 border-t border-white/5 shrink-0">
        
        {/* SÉLECTEUR DE PERSONA */}
        <div className="grid grid-cols-2 gap-2 max-w-lg mx-auto mb-4">
          <button 
            onClick={() => handlePersonaSwitch('medical')}
            className={`py-3 rounded-xl font-black uppercase text-[9px] tracking-widest border transition-all ${activePersona === 'medical' ? 'bg-emerald-500 text-black border-emerald-400' : 'bg-zinc-800/40 text-zinc-500 border-white/5'}`}
          >
            Médical
          </button>
          <button 
            onClick={() => handlePersonaSwitch('humour')}
            className={`py-3 rounded-xl font-black uppercase text-[9px] tracking-widest border transition-all ${activePersona === 'humour' ? 'bg-amber-500 text-black border-amber-400' : 'bg-zinc-800/40 text-zinc-500 border-white/5'}`}
          >
            Humour
          </button>
          <button 
            onClick={() => handlePersonaSwitch('detective')}
            className={`py-3 rounded-xl font-black uppercase text-[9px] tracking-widest border transition-all ${activePersona === 'detective' ? 'bg-zinc-100 text-black border-white' : 'bg-zinc-800/40 text-zinc-500 border-white/5'}`}
          >
            Détective
          </button>
          <button 
            onClick={() => handlePersonaSwitch('dev')}
            className={`py-3 rounded-xl font-black uppercase text-[9px] tracking-widest border transition-all ${activePersona === 'dev' ? 'bg-blue-500 text-black border-blue-400' : 'bg-zinc-800/40 text-zinc-500 border-white/5'}`}
          >
            Dév 2026
          </button>
        </div>

        {/* CONTRÔLES SYSTÈME */}
        <div className="grid grid-cols-2 gap-2 max-w-lg mx-auto mb-6">
          <div className="relative">
            <select 
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full py-3 bg-zinc-800/80 text-zinc-400 rounded-xl border border-white/5 font-bold uppercase text-[9px] tracking-widest appearance-none text-center outline-none"
            >
              <option value="Charon">Voix: Charon</option>
              <option value="Puck">Voix: Puck</option>
              <option value="Kore">Voix: Kore</option>
              <option value="Fenrir">Voix: Fenrir</option>
              <option value="Zephyr">Voix: Zephyr</option>
            </select>
          </div>

          <button 
            onClick={() => setIsMuted(!isMuted)}
            className={`py-3 rounded-xl font-black uppercase text-[9px] tracking-widest border transition-all ${isMuted ? 'bg-red-600 text-white border-red-400' : 'bg-zinc-800/40 text-zinc-400 border-white/5'}`}
          >
            {isMuted ? 'Micro OFF' : 'Micro ON'}
          </button>

          <button 
            onClick={() => fileInputRef.current?.click()}
            className="py-3 bg-zinc-800/40 text-zinc-600 rounded-xl border border-white/5 font-bold uppercase text-[9px] tracking-widest active:bg-zinc-700"
          >
            Importer
          </button>
          <button 
            onClick={() => { if(confirm('RAZ Mémoire ?')) clearHistory(); }}
            className="py-3 bg-zinc-800/40 text-red-500/30 rounded-xl border border-white/5 font-bold uppercase text-[9px] tracking-widest"
          >
            RAZ Mémoire
          </button>
        </div>

        {/* ACTIONS MAITRESSES */}
        <div className="flex flex-col gap-3 max-w-lg mx-auto">
          <button 
            onClick={isConnected ? disconnect : () => connect(systemInstruction)}
            disabled={isConnecting}
            className={`w-full py-5 rounded-2xl font-black uppercase text-sm tracking-[0.3em] shadow-2xl transition-all active:scale-[0.97] ${isConnected ? 'bg-white text-black shadow-[0_0_30px_rgba(255,255,255,0.2)]' : 'bg-blue-600 text-white border-b-4 border-blue-900'}`}
          >
            {isConnecting ? 'CHARGEMENT...' : isConnected ? 'COUPER LA LIAISON' : 'ACTIVER LA LIAISON'}
          </button>

          <button 
            onClick={handleExtract}
            className="w-full py-3.5 rounded-xl font-black uppercase text-[10px] tracking-widest border border-white/5 bg-transparent text-zinc-500 hover:text-white transition-all"
          >
            Sauver & Extraire Dossier
          </button>
        </div>
        <input type="file" ref={fileInputRef} onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              const reader = new FileReader();
              reader.onload = (ev) => importHistory(ev.target?.result as string);
              reader.readAsText(file);
            }
        }} className="hidden" accept=".txt" />
      </section>

      {/* Monitor Overlay */}
      <div className={`fixed inset-x-0 bottom-0 h-[80vh] bg-black z-[120] border-t border-zinc-800 transition-transform duration-500 ease-out ${showMonitor ? 'translate-y-0' : 'translate-y-full'}`}>
        <MonitoringPanel logs={logs} onClear={clearLogs} onClose={() => setShowMonitor(false)} />
      </div>
    </div>
  );
};

export default App;
