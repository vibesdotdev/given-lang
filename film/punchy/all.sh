cd $(dirname $0); export FF=/tmp/claude-0/s/720462579639/scratchpad/ff8 LD_LIBRARY_PATH=; for i in 0 1 2 3; do node film.cjs $((i*1125)) $((i*1125+1125)) p$i.mp4 & done; wait
for i in 0 1 2 3; do echo "file p$i.mp4"; done > list.txt
LD_LIBRARY_PATH=$FF/lib $FF/bin/ffmpeg -v error -y -f concat -i list.txt -i music.wav -c:v libx264 -preset slow -crf 18 -maxrate 18M -bufsize 30M -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -shortest -movflags +faststart $1
LD_LIBRARY_PATH=$FF/lib $FF/bin/ffmpeg -hide_banner -i $1 2>&1 | grep -E 'Duration|Stream'; ls -la $1
