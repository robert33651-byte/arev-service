bash build10.sh /home/claude/arev-stadii/mobile out/app.js 2>&1 | grep -i error; bash reset.sh; timeout 400 node t21.js ${1:-390} 2>&1 | cut -c1-900
