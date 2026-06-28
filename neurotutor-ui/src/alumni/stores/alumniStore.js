import { create } from "zustand";

const useAlumniStore = create((set, get) => ({
  // ── Resume state ─────────────────────────────────────────────────
  resumeStatus: "idle", // idle | uploading | parsing | done
  resumeFileName: null,
  extractedSkills: [],
  extractedExperience: null,
  targetCompanies: [], // company IDs matched from resume

  // ── Filter ───────────────────────────────────────────────────────
  activeCompanyFilter: "all",
  searchQuery: "",

  // ── Connections ──────────────────────────────────────────────────
  // Map of alumniId → "pending" | "connected"
  connections: {},

  // ── Profile modal ─────────────────────────────────────────────────
  selectedAlumni: null,

  // ── Actions ──────────────────────────────────────────────────────
  setResumeStatus: (status) => set({ resumeStatus: status }),

  setResumeData: (fileName, skills, experience, targetCompanies) =>
    set({ resumeFileName: fileName, extractedSkills: skills, extractedExperience: experience, targetCompanies }),

  setFilter: (companyId) => set({ activeCompanyFilter: companyId }),
  setSearch: (q) => set({ searchQuery: q }),

  openProfile: (alumni) => set({ selectedAlumni: alumni }),
  closeProfile: () => set({ selectedAlumni: null }),

  sendConnection: (alumniId) => {
    set((s) => ({
      connections: { ...s.connections, [alumniId]: "pending" },
    }));
    // Simulate acceptance after 2.5s
    setTimeout(() => {
      set((s) => ({
        connections: { ...s.connections, [alumniId]: "connected" },
      }));
    }, 2500);
  },

  getConnectionStatus: (alumniId) => get().connections[alumniId] || null,

  resetResume: () =>
    set({
      resumeStatus: "idle",
      resumeFileName: null,
      extractedSkills: [],
      extractedExperience: null,
      targetCompanies: [],
    }),
}));

export default useAlumniStore;
