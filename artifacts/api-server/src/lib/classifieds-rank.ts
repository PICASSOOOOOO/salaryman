/** LET PABLO PICK: plain math over each applicant's record, so it is free, instant and explainable. */
export type Candidate = {
  userId: string;
  stars: number | null;
  ratings: number;
  jobsDone: number;
  sameKindDone: number;
  askFiat: number;
  onTeam: boolean;
};

export function candidateScore(c: Candidate, payFiat: number): number {
  // Two pretend 3.5-star ratings keep one lucky 5-star review from beating a long record.
  const stars = ((c.stars ?? 0) * c.ratings + 3.5 * 2) / (c.ratings + 2);
  const saving = payFiat > 0 ? Math.max(-1, Math.min(1, (payFiat - c.askFiat) / payFiat)) : 0;
  return stars * 20
    + Math.min(c.jobsDone, 20)
    + Math.min(c.sameKindDone, 10) * 2
    + saving * 15
    + (c.onTeam ? 10 : 0);
}

export function rankCandidates<T extends Candidate>(candidates: readonly T[], payFiat: number): T[] {
  return [...candidates].sort((a, b) =>
    candidateScore(b, payFiat) - candidateScore(a, payFiat) || a.userId.localeCompare(b.userId));
}
