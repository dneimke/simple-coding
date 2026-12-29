import fs from 'node:fs';
import path from 'node:path';
import { convertSportscodeXml } from '../src/utils/sportscodeConverter.js';

export { convertSportscodeXml };

export function decodeSportscodeXml(buffer) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
        return bytes.toString('utf16le').replace(/^\uFEFF/, '');
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
        const swapped = Buffer.alloc(bytes.length - (bytes.length % 2));
        for (let i = 0; i + 1 < bytes.length; i += 2) {
            swapped[i] = bytes[i + 1];
            swapped[i + 1] = bytes[i];
        }
        return swapped.toString('utf16le').replace(/^\uFEFF/, '');
    }
    return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

function executeCli() {
    const args = process.argv.slice(2);
    const inputPath = args[0] || 'C:/Users/darre/.gemini/antigravity/brain/44353ad7-c40f-4ecf-8880-0658d6c845d3/.user_uploaded/media_1794209879855_46215ee0.xml';
    const outDirArgIdx = args.indexOf('--out-dir');
    const outDir = outDirArgIdx !== -1 ? args[outDirArgIdx + 1] : 'spikes/sequences/out';

    const mapTeamArgIdx = args.indexOf('--map-team');
    const mapTeam = {};
    if (mapTeamArgIdx !== -1) {
        const pairs = args[mapTeamArgIdx + 1].split(',');
        pairs.forEach(p => {
            const [from, to] = p.split(':');
            if (from && to) mapTeam[from.trim()] = to.trim();
        });
    }

    if (!fs.existsSync(inputPath)) {
        console.error(`Input file not found: ${inputPath}`);
        process.exit(1);
    }

    const xmlSource = decodeSportscodeXml(fs.readFileSync(inputPath));
    const result = convertSportscodeXml(xmlSource, { mapTeam });

    if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
    }

    const baseNameArgIdx = args.indexOf('--name');
    const baseName = baseNameArgIdx !== -1
        ? args[baseNameArgIdx + 1]
        : 'h1w-thunder-v-blaze';

    const outXmlPath = path.join(outDir, `${baseName}-converted.xml`);
    const outJsonPath = path.join(outDir, `${baseName}-converted.json`);
    const outReportPath = path.join(outDir, `${baseName}-sequences.md`);

    fs.writeFileSync(outXmlPath, result.xml, 'utf8');
    fs.writeFileSync(outJsonPath, JSON.stringify(result.game, null, 2), 'utf8');
    fs.writeFileSync(outReportPath, result.markdownReport, 'utf8');

    console.log(`Successfully converted ${result.game.events.length} events for ${result.game.name}:`);
    console.log(`- Sportscode XML: ${outXmlPath}`);
    console.log(`- Match JSON:     ${outJsonPath}`);
    console.log(`- Sequence Report:${outReportPath}`);
    console.log(`\nClassification Summary:`);
    console.log(`- Total Attacks:  ${result.sequences.stats.entryCount}`);
    console.log(`- Circle Entries: ${result.sequences.stats.circleEntries.total} (${result.sequences.stats.circleEntries.counter} Counter, ${result.sequences.stats.circleEntries.buildUp} Build-Up)`);
    console.log(`- 25m Entries:    ${result.sequences.stats.a25Entries.total} (${result.sequences.stats.a25Entries.counter} Counter, ${result.sequences.stats.a25Entries.buildUp} Build-Up)`);
}

if (process.argv[1] && process.argv[1].endsWith('convert-sportscode-xml.js')) {
    executeCli();
}
