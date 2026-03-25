"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatHeatmapJson = formatHeatmapJson;
exports.formatAuthorsJson = formatAuthorsJson;
exports.formatActivityJson = formatActivityJson;
exports.formatChurnJson = formatChurnJson;
exports.formatWordsJson = formatWordsJson;
exports.formatCompareJson = formatCompareJson;
function formatHeatmapJson(commits) {
    const dayCounts = new Map();
    for (const c of commits) {
        const key = c.date.toISOString().slice(0, 10);
        dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
    }
    const entries = Array.from(dayCounts.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date));
    return JSON.stringify({
        totalCommits: commits.length,
        activeDays: dayCounts.size,
        heatmap: entries,
    }, null, 2);
}
function formatAuthorsJson(authors) {
    return JSON.stringify({
        totalAuthors: authors.length,
        authors: authors.map((a) => ({
            name: a.name,
            email: a.email,
            commits: a.commits,
            insertions: a.insertions,
            deletions: a.deletions,
            filesChanged: a.filesChanged,
            firstCommit: a.firstCommit.toISOString(),
            lastCommit: a.lastCommit.toISOString(),
        })),
    }, null, 2);
}
function formatActivityJson(stats) {
    const hours = stats.hourly.map((count, hour) => ({
        hour: `${hour.toString().padStart(2, '0')}:00`,
        commits: count,
    }));
    const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const days = stats.daily.map((count, day) => ({
        day: DAYS[day],
        commits: count,
    }));
    return JSON.stringify({
        hourly: hours,
        daily: days,
        peakHour: `${stats.hourlyPeak.toString().padStart(2, '0')}:00`,
        peakDay: DAYS[stats.dailyPeak],
    }, null, 2);
}
function formatChurnJson(files) {
    return JSON.stringify({
        totalFiles: files.length,
        files: files.map((f) => ({
            file: f.file,
            totalChanges: f.changes,
            insertions: f.insertions,
            deletions: f.deletions,
            commits: f.commits,
        })),
    }, null, 2);
}
function formatWordsJson(commits) {
    const stopWords = new Set([
        'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
        'of', 'with', 'by', 'from', 'is', 'it', 'this', 'that', 'are', 'was',
        'be', 'have', 'has', 'had', 'not', 'no', 'do', 'did', 'does', 'will',
        'would', 'could', 'should', 'may', 'might', 'can', 'shall', 'as', 'if',
        'when', 'than', 'into', 'so', 'we', 'they', 'them', 'he', 'she', 'i',
        'my', 'your', 'its', 'our', 'their', 'some', 'all', 'any', 'each',
        'up', 'out', 'about', 'been', 'also', 'more', 'only', 'just', 'now',
        'then', 'here', 'there', 'where', 'which', 'who', 'what', 'how',
    ]);
    const wordCounts = new Map();
    for (const c of commits) {
        const words = c.message
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length > 2 && !stopWords.has(w));
        for (const word of words) {
            wordCounts.set(word, (wordCounts.get(word) || 0) + 1);
        }
    }
    const sorted = Array.from(wordCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([word, count]) => ({ word, count }));
    return JSON.stringify({ totalUniqueWords: sorted.length, words: sorted }, null, 2);
}
function formatCompareJson(rangeSpec, commits) {
    const totalInsertions = commits.reduce((s, c) => s + c.insertions, 0);
    const totalDeletions = commits.reduce((s, c) => s + c.deletions, 0);
    const authorMap = new Map();
    for (const c of commits) {
        authorMap.set(c.author, (authorMap.get(c.author) || 0) + 1);
    }
    return JSON.stringify({
        range: rangeSpec,
        commits: commits.length,
        authors: Array.from(authorMap.entries()).map(([name, count]) => ({
            name,
            commits: count,
        })),
        insertions: totalInsertions,
        deletions: totalDeletions,
    }, null, 2);
}
//# sourceMappingURL=output.js.map