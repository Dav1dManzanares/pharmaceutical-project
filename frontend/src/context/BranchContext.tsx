import { createContext, useContext, useState, type ReactNode } from 'react';
import type { BranchDTO } from '../types';

const BRANCH_STORAGE_KEY = 'farmacia_selected_branch';

interface BranchContextValue {
  selectedBranch: BranchDTO | null;
  setSelectedBranch: (branch: BranchDTO | null) => void;
}

const BranchContext = createContext<BranchContextValue | undefined>(undefined);

export const BranchProvider = ({ children }: { children: ReactNode }) => {
  const [selectedBranch, setSelectedBranchState] = useState<BranchDTO | null>(() => {
    try {
      const raw = localStorage.getItem(BRANCH_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as BranchDTO) : null;
    } catch {
      return null;
    }
  });

  const setSelectedBranch = (branch: BranchDTO | null) => {
    setSelectedBranchState(branch);
    if (branch) {
      localStorage.setItem(BRANCH_STORAGE_KEY, JSON.stringify(branch));
    } else {
      localStorage.removeItem(BRANCH_STORAGE_KEY);
    }
  };

  return (
    <BranchContext.Provider value={{ selectedBranch, setSelectedBranch }}>
      {children}
    </BranchContext.Provider>
  );
};

export const useBranch = (): BranchContextValue => {
  const ctx = useContext(BranchContext);
  if (!ctx) {
    throw new Error('useBranch debe utilizarse dentro de BranchProvider.');
  }
  return ctx;
};
