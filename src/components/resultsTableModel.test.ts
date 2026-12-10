import { describe, expect, it } from 'vitest';
import { dataset } from '../app/data';
import { buildScoreboards } from '../features/scoreboards/scoreboards';
import { scoreboardRouteForContest } from '../lib/format';
import { mergeDisplayRows, scoreboardHrefForResult } from './resultsTableModel';

const contests = new Map(dataset.contests.map((contest) => [contest.id, contest]));

describe('results table model', () => {
  it('routes result contest links to scoreboards', () => {
    const roaiResult = dataset.results.find((result) => result.contestId === 'roai-2026-national-ix-x' && result.grade === '9');
    const roaiBaraj = dataset.results.find((result) => result.contestId === 'roai-2026-baraj');
    const oniaResult = dataset.results.find((result) => result.contestId === 'onia-2026-nationala' && result.grade === '10');
    const oniaGuest = dataset.results.find((result) => result.contestId === 'onia-2026-nationala' && result.status === 'guest');

    expect(scoreboardHrefForResult(roaiResult!, contests.get(roaiResult!.contestId)!)).toBe('/scoreboards/roai-2026-ix-x');
    expect(scoreboardHrefForResult(roaiBaraj!, contests.get(roaiBaraj!.contestId)!)).toBe('/scoreboards/roai-2026-baraj');
    expect(scoreboardHrefForResult(oniaResult!, contests.get(oniaResult!.contestId)!)).toBe('/scoreboards/onia-2026-clasa-10');
    expect(scoreboardHrefForResult(oniaGuest!, contests.get(oniaGuest!.contestId)!)).toBe('/scoreboards/onia-2026-clasa-8');
  });

  it('routes the ROAI 2025 grade 7 guest to the national ranking', () => {
    const guest = dataset.results.find((result) => result.contestId === 'roai-2025-national-clasa-7');

    expect(guest).toBeDefined();
    expect(scoreboardHrefForResult(guest!, contests.get(guest!.contestId)!)).toBe('/scoreboards/roai-2025-national-ranking');
    expect(scoreboardRouteForContest(guest!.contestId)).toBe('/scoreboards/roai-2025-national-ranking');
    for (const grade of ['9', '10', '11', '12']) {
      const result = dataset.results.find((row) => row.contestId === `roai-2025-national-clasa-${grade}`)!;
      expect(scoreboardHrefForResult(result, contests.get(result.contestId)!)).toBe(`/scoreboards/roai-2025-clasa-${grade}`);
    }
  });

  it('routes every result to an existing scoreboard', () => {
    const scoreboardPaths = new Set(buildScoreboards(dataset).map((scoreboard) => `/scoreboards/${scoreboard.id}`));

    for (const result of dataset.results) {
      const contest = contests.get(result.contestId)!;
      expect(scoreboardPaths.has(scoreboardHrefForResult(result, contest)), result.id).toBe(true);
      expect(scoreboardPaths.has(scoreboardRouteForContest(contest.id)), contest.id).toBe(true);
    }
  });

  it('shows ONIA grade 8 guests as status rows', () => {
    const guest = dataset.results.find((result) => result.contestId === 'onia-2026-nationala' && result.status === 'guest');
    const displayRows = mergeDisplayRows([guest!], contests);

    expect(displayRows[0].context.label).toBe('ONIA VIII');
    expect(displayRows[0].placeLabel).toBe('-');
    expect(displayRows[0].scoreLabel).not.toBe('-');
    expect(displayRows[0].outcome).toEqual({ label: 'GUEST', kind: 'guest' });
  });

  it('merges split ROAI Lot rows for one person and year', () => {
    const rows = dataset.results.filter((result) =>
      result.personId === 'dedu-razvan-matei' &&
      result.circuit === 'ROAI' &&
      result.year === 2026 &&
      result.stage === 'lot'
    );
    const displayRows = mergeDisplayRows(rows, contests);

    expect(rows).toHaveLength(2);
    expect(displayRows).toHaveLength(1);
    expect(displayRows[0].context.label).toBe('ROAI Lot');
    expect(displayRows[0].placeDetails.map((detail) => detail.target)).toEqual(['IAIO', 'CEOAI']);
  });

  it('shows ROAI Baraj as its own profile result context', () => {
    const row = dataset.results.find((result) =>
      result.contestId === 'roai-2026-baraj' &&
      result.personId === 'dedu-razvan-matei'
    );
    const displayRows = mergeDisplayRows([row!], contests);

    expect(displayRows[0].context.label).toBe('ROAI Baraj');
    expect(displayRows[0].placeLabel).toBe('#1');
    expect(displayRows[0].scoreLabel).toBe('200/200');
    expect(displayRows[0].outcome).toEqual({ label: 'Lot', kind: 'qualification' });
  });
});
