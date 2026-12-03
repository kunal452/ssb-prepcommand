import React, { useState } from 'react';
import { X, Cpu, ShieldCheck } from 'lucide-react';
import { getAiSettings, saveAiSettings } from '../lib/api.js';

export default function SettingsModal({ open, onClose }) {
  const initial = getAiSettings();
  const [provider, setProvider] = useState(initial.provider || 'offline');
  const [apiKey, setApiKey] = useState(initial.apiKey || '');
  const [model, setModel] = useState(initial.model || '');

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    saveAiSettings({ provider, apiKey: apiKey.trim(), model: model.trim() });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-100">Hybrid AI Engine Settings</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 mt-4">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
            <span>
              <strong>Offline SSB Evaluator</strong> works automatically with zero API keys. Add a Groq, OpenRouter, or Gemini key below if you want live cloud LLM reasoning and Whisper audio transcription.
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Inference Provider
            </label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="offline">Built-in Offline SSB NLP & Rubric Engine (Default)</option>
              <option value="groq">Groq API (llama-3.3-70b-versatile + Whisper)</option>
              <option value="openrouter">OpenRouter API</option>
              <option value="gemini">Google Gemini API</option>
            </select>
          </div>

          {provider !== 'offline' && (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  API Key (stored locally in your browser)
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={`Enter your ${provider.toUpperCase()} API key`}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Model Override (Optional)
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={
                    provider === 'groq'
                      ? 'llama-3.3-70b-versatile'
                      : provider === 'gemini'
                      ? 'gemini-2.5-flash'
                      : 'meta-llama/llama-3.3-70b-instruct'
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-700 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white"
            >
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
