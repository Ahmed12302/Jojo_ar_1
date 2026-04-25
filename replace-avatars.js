const fs = require('fs');
const glob = require('glob'); // This might not be available, let's use raw node fs
const path = require('path');

function walk(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(function(file) {
        file = dir + '/' + file;
        const stat = fs.statSync(file);
        if (stat && stat.isDirectory()) { 
            results = results.concat(walk(file));
        } else { 
            if (file.endsWith('.tsx') || file.endsWith('.ts')) {
                results.push(file);
            }
        }
    });
    return results;
}

const files = walk('./src');

files.forEach(file => {
   let content = fs.readFileSync(file, 'utf8');
   if (content.includes('ui-avatars.com')) {
       console.log('Processing', file);
       
       // Ensure getAvatarUrl is imported
       if (!content.includes('getAvatarUrl')) {
           // count how many ../ to src
           const depth = file.split('/').length - 3;
           const prefix = depth === 0 ? './' : '../'.repeat(depth);
           const importLine = `import { getAvatarUrl } from '${prefix}utils/imageUtils';\n`;
           // Insert after the last import
           const lastImportIndex = content.lastIndexOf('import ');
           if (lastImportIndex !== -1) {
               const endOfLine = content.indexOf('\n', lastImportIndex);
               content = content.slice(0, endOfLine + 1) + importLine + content.slice(endOfLine + 1);
           } else {
               content = importLine + content;
           }
       }

       // We will replace basic patterns.
       // It's safer to use a regex that matches `https://ui-avatars.com/api/?name=${someVar}&background=...`
       // But we have various patterns.
       content = content.replace(/ \`https:\/\/ui-avatars\.com\/api\/\?name=\$\{([^}]+)\}(?:\|\|[^}]+)?&[^\`]+\`/g, 
           (match, nameVar) => {
               return ` getAvatarUrl(null, ${nameVar})`;
           }
       );
       content = content.replace(/photoURL \|\| \`https:\/\/ui-avatars\.com\/api\/\?name=\$\{([^}]+)\}[^\`]+\`/g, 
           (match, nameVar) => {
               return `getAvatarUrl(photoURL, ${nameVar})`;
           }
       );
       content = content.replace(/\(photoURL \|\| \`https:\/\/ui-avatars\.com[^\`]+\`\)/g, 
           (match) => {
               // Too hard to regex properly, we need to be specific for each file or write a smarter regex
               return match;
           }
       );
       
       fs.writeFileSync(file, content);
   }
});
