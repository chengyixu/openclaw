"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scoreReadme = scoreReadme;
function countWords(text) {
    return text.split(/\s+/).filter(w => w.length > 0).length;
}
function hasCodeBlock(text) {
    return /```[\s\S]*?```/.test(text) || /^    \S/m.test(text);
}
function hasBadges(text) {
    return /\[!\[.*?\]\(.*?\)\]\(.*?\)/.test(text) || /!\[.*?badge.*?\]/i.test(text) || /shields\.io/.test(text) || /img\.shields/.test(text) || /badge/i.test(text);
}
function hasImages(text) {
    return /!\[.*?\]\(.*?\.(png|jpg|jpeg|gif|svg|webp)/i.test(text) || /!\[.*?screenshot/i.test(text) || /!\[.*?demo/i.test(text) || /<img\s/i.test(text);
}
function hasTableOfContents(text) {
    return /table of contents/i.test(text) || /\btoc\b/i.test(text) || /- \[.*?\]\(#.*?\)\n- \[.*?\]\(#.*?\)/m.test(text);
}
function extractSection(content, headingPattern) {
    const lines = content.split('\n');
    let capturing = false;
    let sectionLevel = 0;
    const sectionLines = [];
    for (const line of lines) {
        const headingMatch = line.match(/^(#{1,6})\s+(.+)/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const title = headingMatch[2];
            if (!capturing && headingPattern.test(title)) {
                capturing = true;
                sectionLevel = level;
                continue;
            }
            else if (capturing && level <= sectionLevel) {
                break;
            }
        }
        if (capturing) {
            sectionLines.push(line);
        }
    }
    if (sectionLines.length === 0)
        return null;
    return sectionLines.join('\n').trim();
}
function scoreTitle(content) {
    const result = { name: 'Title', score: 0, maxScore: 10, found: false, suggestions: [] };
    const lines = content.trim().split('\n');
    const firstLine = lines[0]?.trim() || '';
    // Check for H1 heading
    if (/^#\s+.+/.test(firstLine)) {
        result.found = true;
        const title = firstLine.replace(/^#\s+/, '');
        result.score = 5;
        if (title.length >= 3 && title.length <= 60)
            result.score += 2;
        else
            result.suggestions.push('Title should be 3-60 characters for readability.');
        if (/^[A-Z]/.test(title))
            result.score += 1;
        else
            result.suggestions.push('Title should start with a capital letter.');
        // Check for description right after title
        const descLine = lines.slice(1, 5).find(l => l.trim().length > 20 && !l.startsWith('#') && !l.startsWith('!'));
        if (descLine)
            result.score += 2;
        else
            result.suggestions.push('Add a one-line description immediately after the title.');
    }
    else {
        result.suggestions.push('Start your README with a clear # Title heading.');
    }
    return result;
}
function scoreDescription(content) {
    const result = { name: 'Description', score: 0, maxScore: 10, found: false, suggestions: [] };
    const lines = content.trim().split('\n');
    let descriptionText = '';
    // Look for text between title and first section heading
    let pastTitle = false;
    for (const line of lines) {
        if (/^#\s+/.test(line) && !pastTitle) {
            pastTitle = true;
            continue;
        }
        if (/^##\s+/.test(line))
            break;
        if (pastTitle)
            descriptionText += line + '\n';
    }
    descriptionText = descriptionText.trim();
    if (descriptionText.length > 0) {
        result.found = true;
        const words = countWords(descriptionText);
        if (words >= 10)
            result.score += 3;
        else if (words >= 5)
            result.score += 2;
        else
            result.score += 1;
        if (words >= 20 && words <= 100)
            result.score += 3;
        else if (words >= 10)
            result.score += 2;
        else
            result.suggestions.push('Description should be 20-100 words for optimal clarity.');
        if (hasBadges(descriptionText))
            result.score += 2;
        else
            result.suggestions.push('Add badges (build status, npm version, license) for quick project info.');
        if (/\*\*|__/.test(descriptionText) || hasImages(descriptionText))
            result.score += 2;
        else
            result.suggestions.push('Use bold text or images to highlight key features.');
    }
    else {
        result.suggestions.push('Add a clear project description below the title explaining what the tool does.');
    }
    return result;
}
function scoreBadges(content) {
    const result = { name: 'Badges', score: 0, maxScore: 10, found: false, suggestions: [] };
    if (hasBadges(content)) {
        result.found = true;
        result.score = 4;
        const badgePatterns = [
            { pattern: /npm|version/i, label: 'npm version badge' },
            { pattern: /build|ci|actions|travis|circle/i, label: 'CI/build badge' },
            { pattern: /license/i, label: 'license badge' },
            { pattern: /coverage|codecov|coveralls/i, label: 'coverage badge' },
            { pattern: /download/i, label: 'downloads badge' },
        ];
        let badgeCount = 0;
        for (const bp of badgePatterns) {
            if (bp.pattern.test(content))
                badgeCount++;
            else
                result.suggestions.push(`Add a ${bp.label} for better project visibility.`);
        }
        result.score += Math.min(badgeCount * 1.2, 6);
    }
    else {
        result.suggestions.push('Add badges (npm version, build status, license) at the top of your README.');
    }
    result.score = Math.round(result.score);
    return result;
}
function scoreInstallation(content) {
    const result = { name: 'Installation', score: 0, maxScore: 10, found: false, suggestions: [] };
    const section = extractSection(content, /install(ation)?|getting\s*started|setup|quick\s*start/i);
    if (section) {
        result.found = true;
        result.score = 4;
        if (hasCodeBlock(section))
            result.score += 3;
        else
            result.suggestions.push('Include a code block with the install command (e.g., npm install ...).');
        if (/npm|yarn|pnpm|pip|brew|apt|cargo|gem|go\s+get/i.test(section))
            result.score += 2;
        else
            result.suggestions.push('Specify the package manager command for installation.');
        if (countWords(section) >= 15)
            result.score += 1;
        else
            result.suggestions.push('Add a bit more context around installation steps.');
    }
    else {
        // Check if there's install commands anywhere
        if (/npm install|yarn add|pip install/i.test(content)) {
            result.found = true;
            result.score = 3;
            result.suggestions.push('Create a dedicated ## Installation section for better organization.');
        }
        else {
            result.suggestions.push('Add a ## Installation section with clear setup instructions.');
        }
    }
    return result;
}
function scoreUsage(content) {
    const result = { name: 'Usage Examples', score: 0, maxScore: 10, found: false, suggestions: [] };
    const section = extractSection(content, /usage|example|how\s*to\s*use|quick\s*start|getting\s*started/i);
    if (section) {
        result.found = true;
        result.score = 3;
        const codeBlocks = section.match(/```[\s\S]*?```/g) || [];
        if (codeBlocks.length >= 3)
            result.score += 4;
        else if (codeBlocks.length >= 1)
            result.score += 2;
        else
            result.suggestions.push('Add code examples showing common use cases.');
        if (countWords(section) >= 30)
            result.score += 2;
        else
            result.suggestions.push('Expand usage section with more detailed examples.');
        if (codeBlocks.length >= 2)
            result.score += 1;
        else
            result.suggestions.push('Show multiple usage examples for different scenarios.');
    }
    else {
        if (hasCodeBlock(content)) {
            result.score = 2;
            result.found = true;
            result.suggestions.push('Create a dedicated ## Usage section to organize your examples.');
        }
        else {
            result.suggestions.push('Add a ## Usage section with practical code examples.');
        }
    }
    return result;
}
function scoreApiDocs(content) {
    const result = { name: 'API Documentation', score: 0, maxScore: 10, found: false, suggestions: [] };
    const section = extractSection(content, /api|reference|methods|functions|options|configuration|config|commands|cli|flags/i);
    if (section) {
        result.found = true;
        result.score = 4;
        if (hasCodeBlock(section))
            result.score += 2;
        else
            result.suggestions.push('Include code examples in API documentation.');
        const hasTable = /\|.*\|.*\|/.test(section);
        if (hasTable)
            result.score += 2;
        else
            result.suggestions.push('Use markdown tables to document parameters/options.');
        if (countWords(section) >= 50)
            result.score += 2;
        else
            result.suggestions.push('Provide more detailed API documentation.');
    }
    else {
        result.suggestions.push('Add API documentation (## API or ## Options) describing available functions/commands.');
    }
    return result;
}
function scoreContributing(content) {
    const result = { name: 'Contributing Guide', score: 0, maxScore: 10, found: false, suggestions: [] };
    const section = extractSection(content, /contribut(ing|e|ion)|development|develop/i);
    if (section) {
        result.found = true;
        result.score = 5;
        if (/fork|pull\s*request|pr|issue/i.test(section))
            result.score += 2;
        else
            result.suggestions.push('Mention the PR/fork workflow for contributors.');
        if (hasCodeBlock(section))
            result.score += 2;
        else
            result.suggestions.push('Include setup commands for contributors (git clone, npm install, etc.).');
        if (/code\s*of\s*conduct|guideline|standard/i.test(section))
            result.score += 1;
        else
            result.suggestions.push('Reference a code of conduct or contribution guidelines.');
    }
    else {
        if (/CONTRIBUTING\.md/i.test(content)) {
            result.found = true;
            result.score = 6;
            result.suggestions.push('Also include a brief contributing summary in the README itself.');
        }
        else {
            result.suggestions.push('Add a ## Contributing section to welcome community contributions.');
        }
    }
    return result;
}
function scoreLicense(content) {
    const result = { name: 'License', score: 0, maxScore: 10, found: false, suggestions: [] };
    const section = extractSection(content, /license/i);
    const hasLicenseMention = /\bMIT\b|\bISC\b|\bApache\b|\bGPL\b|\bBSD\b|\blicense\b/i.test(content);
    if (section || hasLicenseMention) {
        result.found = true;
        result.score = 6;
        if (/MIT|ISC|Apache|GPL|BSD|MPL|LGPL|AGPL/i.test(content))
            result.score += 2;
        else
            result.suggestions.push('Specify the exact license type (MIT, Apache-2.0, etc.).');
        if (/LICENSE(\.md|\.txt)?/i.test(content))
            result.score += 2;
        else
            result.suggestions.push('Link to the LICENSE file in your repository.');
    }
    else {
        result.suggestions.push('Add a ## License section specifying the project license.');
    }
    return result;
}
function scoreVisuals(content) {
    const result = { name: 'Screenshots / GIFs', score: 0, maxScore: 10, found: false, suggestions: [] };
    if (hasImages(content)) {
        result.found = true;
        result.score = 5;
        const imageCount = (content.match(/!\[.*?\]\(.*?\)/g) || []).length + (content.match(/<img\s/gi) || []).length;
        if (imageCount >= 3)
            result.score += 3;
        else if (imageCount >= 2)
            result.score += 2;
        else
            result.score += 1;
        if (/\.gif/i.test(content) || /demo|preview|screencast/i.test(content))
            result.score += 2;
        else
            result.suggestions.push('Add an animated GIF or demo video showing the tool in action.');
    }
    else {
        result.suggestions.push('Add screenshots or GIFs showing your project in action — visuals dramatically improve README engagement.');
    }
    return result;
}
function scoreTableOfContents(content) {
    const result = { name: 'Table of Contents', score: 0, maxScore: 10, found: false, suggestions: [] };
    if (hasTableOfContents(content)) {
        result.found = true;
        result.score = 7;
        const tocLinks = content.match(/- \[.*?\]\(#.*?\)/g) || [];
        if (tocLinks.length >= 5)
            result.score += 3;
        else if (tocLinks.length >= 3)
            result.score += 2;
        else
            result.score += 1;
    }
    else {
        const headingCount = (content.match(/^#{2,3}\s+/gm) || []).length;
        if (headingCount >= 4) {
            result.suggestions.push('Your README has many sections — add a Table of Contents for easy navigation.');
        }
        else {
            result.suggestions.push('Consider adding a Table of Contents for longer READMEs.');
        }
    }
    return result;
}
function computeGrade(percentage) {
    if (percentage >= 95)
        return 'A+';
    if (percentage >= 90)
        return 'A';
    if (percentage >= 85)
        return 'A-';
    if (percentage >= 80)
        return 'B+';
    if (percentage >= 75)
        return 'B';
    if (percentage >= 70)
        return 'B-';
    if (percentage >= 65)
        return 'C+';
    if (percentage >= 60)
        return 'C';
    if (percentage >= 55)
        return 'C-';
    if (percentage >= 50)
        return 'D+';
    if (percentage >= 45)
        return 'D';
    if (percentage >= 40)
        return 'D-';
    return 'F';
}
function scoreReadme(content) {
    const sections = [
        scoreTitle(content),
        scoreDescription(content),
        scoreBadges(content),
        scoreInstallation(content),
        scoreUsage(content),
        scoreApiDocs(content),
        scoreContributing(content),
        scoreLicense(content),
        scoreVisuals(content),
        scoreTableOfContents(content),
    ];
    const totalScore = sections.reduce((sum, s) => sum + s.score, 0);
    const maxTotal = sections.reduce((sum, s) => sum + s.maxScore, 0);
    const percentage = Math.round((totalScore / maxTotal) * 100);
    const grade = computeGrade(percentage);
    const overallSuggestions = [];
    const missingSections = sections.filter(s => !s.found);
    if (missingSections.length > 3) {
        overallSuggestions.push(`Your README is missing ${missingSections.length} key sections. Focus on adding: ${missingSections.slice(0, 3).map(s => s.name).join(', ')}.`);
    }
    const wordCount = countWords(content);
    if (wordCount < 100) {
        overallSuggestions.push('Your README is quite short. Aim for at least 200-500 words.');
    }
    else if (wordCount > 3000) {
        overallSuggestions.push('Your README is very long. Consider splitting detailed docs into separate files.');
    }
    if (!hasCodeBlock(content)) {
        overallSuggestions.push('No code blocks found. READMEs with code examples get 2x more engagement.');
    }
    return { sections, totalScore, maxTotal, grade, overallSuggestions };
}
//# sourceMappingURL=scorer.js.map