with open('src/App.tsx', 'r') as f:
    content = f.read()

# El problema: después de "/* controles táctiles on-screen */\n<div ..."
// hay múltiples divs hermanos que React no puede procesar

# Patrón: desde el div con className "pointer-events-auto fixed bottom-0..."
# hasta antes de la siguiente sección importante

# Voy a envolver TODO el bloque de controles táctiles en un div padre adicional
# después del div exterior ya existente

old_block = '''/* controles táctiles on-screen */\n<div\n  className=\"pointer-events-auto fixed bottom-0 left-0 right-0 z-10 flex items-end justify-between p-3 sm:p-6\"\n>\n  <div className=\"pointer-events-auto absolute bottom-0 left-0 right-0 sm:w-1/2 sm:top-1/2 -translate-y-1/2 flex flex-col items-center gap-2\">\n    <div className=\"pointer-events-auto w-24 h-24 rounded-2xl bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] flex items-center justify-center -rotate-6 sm:w-28 sm:h-28\">\n      <span className=\"text-4xl\" aria-hidden=\"true\">🎮</span>\n      <span className=\"text-xs sm:text-base font-bold opacity-80\">Joystick</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute -bottom-4 -left-4 flex items-center justify-center text-[20px]\">\n      <span>W</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute bottom-4 right-4 flex items-center justify-center text-[20px]\">\n      <span>S</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 -left-4 flex items-center justify-center text-[20px]\">\n      <span>A</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 right-4 flex items-center justify-center text-[20px]\">\n      <span>D</span>\n    </div>\n  </div>\n  <div className=\"pointer-events-auto flex flex-col items-end gap-2 sm:gap-3\">\n    <button'''

new_block = '''/* controles táctiles on-screen */\n<div\n  className=\"pointer-events-auto fixed bottom-0 left-0 right-0 z-10 flex items-end justify-between p-3 sm:p-6\"\n>\n  <div className=\"pointer-events-auto absolute bottom-0 left-0 right-0 sm:w-1/2 sm:top-1/2 -translate-y-1/2 flex flex-col items-center gap-2\">\n    <div className=\"pointer-events-auto w-24 h-24 rounded-2xl bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] flex items-center justify-center -rotate-6 sm:w-28 sm:h-28\">\n      <span className=\"text-4xl\" aria-hidden=\"true\">🎮</span>\n      <span className=\"text-xs sm:text-base font-bold opacity-80\">Joystick</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute -bottom-4 -left-4 flex items-center justify-center text-[20px]\">\n      <span>W</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute bottom-4 right-4 flex items-center justify-center text-[20px]\">\n      <span>S</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 -left-4 flex items-center justify-center text-[20px]\">\n      <span>A</span>\n    </div>\n    <div className=\"pointer-events-auto w-16 h-16 rounded-full bg-[rgba(241,245,249,0.9)] border-2 border-[#CBD5E1] shadow-[0_4px_14px_rgba(15,23,42,0.14)] sm:w-20 sm:h-20 absolute top-4 right-4 flex items-center justify-center text-[20px]\">\n      <span>D</span>\n    </div>\n  </div>\n  </div>\n  <div className=\"pointer-events-auto flex flex-col items-end gap-2 sm:gap-3\">\n    <button'''

if old_block in content:
    new_content = content.replace(old_block, new_block)
    with open('src/App.tsx', 'w') as f:
        f.write(new_content)
    print('App.tsx: bloque de controles táctiles arreglado - wrap adicional añadido')
else:
    print('Pattern not found - checking for variations')
    # Debug
    idx = content.find('pointer-events-auto fixed bottom-0')
    if idx != -1:
        print(f'Found at index {idx}')
        print(repr(content[idx:idx+120]))
