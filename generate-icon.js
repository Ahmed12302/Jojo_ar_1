const fs = require('fs');
const path = require('path');

// A simple 16x16 blue circle PNG base64 (as a placeholder)
// I will use a slightly larger base64 for a chat icon if possible, but a simple colored circle is fine for now.
const base64Png = "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAQAAAAAYLlVAAAABGdBTUEAALGPC/xhBQAAACBjSFJNAAB6JgAAgIQAAPoAAACA6AAAdTAAAOpgAAA6mAAAF3CculE8AAAAAmJLR0QA/4ePzL8AAAAJcEhZcwAACxMAAAsTAQCanBgAAAAHdElNRQfmAw0IMyO4n5QAAAAkSURBVFjD7cExAQAAAMKg9U9tCy8gAAAAAAAAAAAAAAAAAAAADmXwAAE6x7W2AAAAAElFTkSuQmCC";

const buffer = Buffer.from(base64Png, 'base64');
fs.writeFileSync(path.join(__dirname, 'public', 'icon.png'), buffer);
console.log('Icon generated successfully');
