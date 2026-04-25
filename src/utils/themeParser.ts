export function parseXmlTheme(xmlString: string) {
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
    
    // Check if it's a valid XML map (common in android SharedPreferences backups which Delta uses)
    const mapNode = xmlDoc.querySelector('map');
    if (!mapNode) {
      throw new Error('الملف لا يحتوي على بنية ثيم صحيحة.');
    }

    const themeColors: Record<string, string> = {};

    // Helper to convert signed int color to hex
    const intToHex = (intColor: number) => {
      // Handle signed 32-bit integer colors (ARGB format commonly used in Android)
      const hex = (intColor >>> 0).toString(16).padStart(8, '0');
      // Convert ARGB to RGBA or just RGB for CSS
      // ARGB -> #AARRGGBB
      // CSS Needs #RRGGBB or #RRGGBBAA
      const a = hex.substring(0, 2);
      const r = hex.substring(2, 4);
      const g = hex.substring(4, 6);
      const b = hex.substring(6, 8);
      
      // We will just use #RRGGBB and handle opacity manually if needed, or rgba.
      // But Tailwind CSS variables prefer raw colors or Hex. Let's return Hex #RRGGBB
      return `#${r}${g}${b}`;
    };

    // Extract colors
    const ints = xmlDoc.querySelectorAll('int');
    ints.forEach(node => {
      const name = node.getAttribute('name');
      const value = node.getAttribute('value');
      
      if (name && value) {
        const intVal = parseInt(value, 10);
        if (!isNaN(intVal)) {
          themeColors[name] = intToHex(intVal);
        }
      }
    });

    const strings = xmlDoc.querySelectorAll('string');
    const themeStrings: Record<string, string> = {};
    strings.forEach(node => {
      const name = node.getAttribute('name');
      const value = node.textContent;
      if (name && value) {
        themeStrings[name] = value;
      }
    });

    return { colors: themeColors, strings: themeStrings };
  } catch (error) {
    console.error('Error parsing theme XML:', error);
    throw new Error('حدث خطأ أثناء قراءة ملف الثيم. تأكد أنه ملف ثيم صالح.');
  }
}
