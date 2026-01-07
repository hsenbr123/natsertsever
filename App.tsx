
import React, { useState, useCallback } from 'react';
import { GoogleGenAI } from "@google/genai";
import { getSubnetHosts, ipToLong, longToIp } from './utils/ipUtils';
import { NATRule, GeneratorConfig } from './types';

const App: React.FC = () => {
  const [config, setConfig] = useState<GeneratorConfig>({
    privateSubnet: '10.180.0.0/24',
    publicStartIp: '95.212.162.0',
    interfaceName: 'eth1',
    portStart: 2001,
    portsPerUser: 2000,
  });

  const [rules, setRules] = useState<NATRule[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [analysis, setAnalysis] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const generateRules = useCallback(() => {
    setError(null);
    try {
      const privateIps = getSubnetHosts(config.privateSubnet);
      const pubStartInt = ipToLong(config.publicStartIp);
      
      const PORTS_PER_USER = config.portsPerUser || 2000;
      const START_PORT = config.portStart || 2001;
      const newRules: NATRule[] = [];

      privateIps.forEach((privIp, index) => {
        // Deterministic 1:4 mapping: 4 private IPs per 1 public IP
        const pubIndex = Math.floor(index / 4);
        const currentPubIp = longToIp(pubStartInt + pubIndex);
        
        // Position within the current group of 4 (resets every 4 IPs)
        const userPositionInGroup = index % 4;
        
        // Port calculation resets for every new public IP because of userPositionInGroup (0, 1, 2, 3)
        const pStart = START_PORT + (userPositionInGroup * PORTS_PER_USER);
        const pEnd = pStart + PORTS_PER_USER - 1;

        const protocols: ('tcp' | 'udp' | 'icmp')[] = ['tcp', 'udp', 'icmp'];
        
        protocols.forEach(proto => {
          const command = `-A POSTROUTING -p ${proto} -s ${privIp}/32 -o ${config.interfaceName} -j SNAT --to-source ${currentPubIp}:${pStart}-${pEnd}`;
          
          newRules.push({
            privateIp: privIp,
            publicIp: currentPubIp,
            portStart: pStart,
            portEnd: pEnd,
            protocol: proto,
            rawCommand: command
          });
        });
      });

      setRules(newRules);
    } catch (err) {
      setError("Error in calculation. Please verify IP ranges and CIDR notation.");
      console.error(err);
    }
  }, [config]);

  const analyzeWithAI = async () => {
    if (rules.length === 0) return;
    setIsGenerating(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || "" });
      const prompt = `
        As a Network Security Architect, review these iptables rules:
        Private Subnet: ${config.privateSubnet}
        Public Start IP: ${config.publicStartIp}
        Logic: 1:4 NAT Ratio, ${config.portsPerUser} ports per private IP (Resetting at each new Public IP).
        
        Check for:
        1. Port collision risks.
        2. Expected performance overhead.
        3. Correctness of the SNAT implementation.
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });

      setAnalysis(response.text || "Analysis complete.");
    } catch (err) {
      console.error(err);
      setAnalysis("AI connection failed. Please check your connectivity.");
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = () => {
    const text = rules.map(r => r.rawCommand).join('\n');
    navigator.clipboard.writeText(text);
    alert('Table copied successfully!');
  };

  const downloadScript = () => {
    const text = "#!/bin/bash\n# Generated NAT Rules\n\n" + rules.map(r => r.rawCommand).join('\n');
    const blob = new Blob([text], {type: 'text/plain'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nat_rules_config.sh";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8 font-sans selection:bg-blue-500/30">
      <header className="mb-8 border-b border-slate-700/50 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-black text-white mb-2 tracking-tight">
            NAT <span className="text-blue-500">1:4</span> BUILDER
          </h1>
          <p className="text-slate-400 font-medium">Deterministic SNAT with Dynamic Port Segments</p>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 bg-slate-800 rounded-full border border-slate-700 text-xs font-mono text-slate-300">
          <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
          CONFIGURATION READY
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Input Panel */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-slate-800/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-700 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-100 mb-6 flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-500" fill="currentColor" viewBox="0 0 20 20"><path d="M5 4a1 1 0 00-2 0v7.268a2 2 0 000 3.464V16a1 1 0 102 0v-1.268a2 2 0 000-3.464V4zM11 4a1 1 0 10-2 0v1.268a2 2 0 000 3.464V16a1 1 0 102 0V8.732a2 2 0 000-3.464V4zM16 3a1 1 0 011 1v7.268a2 2 0 010 3.464V16a1 1 0 11-2 0v-1.268a2 2 0 010-3.464V4a1 1 0 011-1z"></path></svg>
              Parameters
            </h2>
            
            <div className="space-y-4">
              <div className="group">
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Private Subnet</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all group-hover:border-slate-600"
                  value={config.privateSubnet}
                  onChange={(e) => setConfig({...config, privateSubnet: e.target.value})}
                  placeholder="10.180.0.0/24"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Starting Public IP</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={config.publicStartIp}
                  onChange={(e) => setConfig({...config, publicStartIp: e.target.value})}
                  placeholder="95.212.162.0"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1">Target Interface</label>
                <input 
                  type="text" 
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  value={config.interfaceName}
                  onChange={(e) => setConfig({...config, interfaceName: e.target.value})}
                />
              </div>

              <div className="pt-4 mt-4 border-t border-slate-700/50">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1 text-center">Ports Per IP</label>
                    <input 
                      type="number" 
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all text-center font-mono text-blue-400"
                      value={config.portsPerUser}
                      onChange={(e) => setConfig({...config, portsPerUser: parseInt(e.target.value) || 0})}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5 ml-1 text-center">Start Port</label>
                    <input 
                      type="number" 
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all text-center font-mono text-blue-400"
                      value={config.portStart}
                      onChange={(e) => setConfig({...config, portStart: parseInt(e.target.value) || 0})}
                    />
                  </div>
                </div>
              </div>
            </div>

            {error && <div className="mt-4 p-3 bg-red-950/40 border border-red-500/50 text-red-200 text-xs rounded-xl">{error}</div>}

            <button 
              onClick={generateRules}
              className="w-full mt-6 bg-blue-600 hover:bg-blue-500 text-white font-black text-sm py-4 rounded-xl transition-all shadow-[0_0_20px_rgba(37,99,235,0.3)] active:scale-[0.97]"
            >
              GENERATE CONFIGURATION
            </button>
          </div>
        </div>

        {/* Output Area */}
        <div className="lg:col-span-8 flex flex-col space-y-6">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl flex flex-col flex-1 min-h-[600px]">
            <div className="bg-slate-700/50 px-6 py-4 flex justify-between items-center border-b border-slate-700">
              <div className="flex gap-1.5">
                <div className="w-3 h-3 rounded-full bg-slate-600"></div>
                <div className="w-3 h-3 rounded-full bg-slate-600"></div>
                <div className="w-3 h-3 rounded-full bg-slate-600"></div>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={copyToClipboard}
                  disabled={rules.length === 0}
                  className="flex items-center gap-2 px-4 py-1.5 text-xs bg-slate-900/50 hover:bg-slate-900 text-slate-300 rounded-lg font-bold border border-slate-600 disabled:opacity-40 transition-all hover:text-white"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" /></svg>
                  COPY TABLE
                </button>
                <button 
                  onClick={downloadScript}
                  disabled={rules.length === 0}
                  className="flex items-center gap-2 px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold shadow-lg disabled:opacity-40 transition-all active:scale-95"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  SAVE AS SCRIPT
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-auto p-6 font-mono text-[13px] leading-relaxed bg-slate-950/80 scrollbar-thin scrollbar-thumb-slate-700">
              {rules.length > 0 ? (
                <div className="space-y-0.5">
                  {rules.map((rule, i) => (
                    <div key={i} className="flex group hover:bg-white/5 px-2 py-0.5 rounded transition-colors whitespace-nowrap">
                      <span className="text-slate-700 mr-4 select-none inline-block w-8 text-right font-bold">{i+1}</span>
                      <span className={`${rule.protocol === 'tcp' ? 'text-blue-400' : rule.protocol === 'udp' ? 'text-purple-400' : 'text-slate-400'}`}>
                        {rule.rawCommand}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-600 space-y-4">
                  <div className="w-16 h-16 bg-slate-900 rounded-full flex items-center justify-center border border-slate-800">
                    <svg className="w-8 h-8 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M10 20l4-16m4 4l4 4m4-4l-4 4M6 16l-4-4m0 0l4-4m-4 4h18" /></svg>
                  </div>
                  <p className="text-sm font-medium">Configure inputs and generate to view rules.</p>
                </div>
              )}
            </div>
          </div>

          {rules.length > 0 && (
            <div className="bg-slate-800/80 p-6 rounded-2xl border border-slate-700 shadow-2xl shrink-0">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-black text-slate-300 tracking-widest flex items-center gap-2">
                  <span className="p-1 bg-purple-500/20 text-purple-400 rounded">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
                  </span>
                  AI NETWORK AUDIT
                </h3>
                <button 
                  onClick={analyzeWithAI}
                  disabled={isGenerating}
                  className="text-[10px] bg-white text-black hover:bg-slate-200 px-4 py-2 rounded-lg font-black tracking-tighter uppercase transition-all shadow-xl active:scale-95 disabled:opacity-50"
                >
                  {isGenerating ? 'RUNNING AUDIT...' : 'START REVIEW'}
                </button>
              </div>
              
              <div className="text-slate-300 text-sm leading-relaxed">
                {analysis ? (
                  <div className="bg-slate-900 p-5 rounded-xl border border-slate-700 border-l-4 border-l-purple-500 font-medium">
                    {analysis}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl border border-dashed border-slate-700 text-center text-slate-500 text-xs italic">
                    Request an AI audit to verify port allocation and security policy.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <footer className="mt-12 text-center text-slate-600 text-[10px] font-bold border-t border-slate-800/50 pt-8 uppercase tracking-[0.3em]">
        <p>Deterministic NAT Engine v2.5 &bull; Professional Custom Port Segments</p>
      </footer>
    </div>
  );
};

export default App;
