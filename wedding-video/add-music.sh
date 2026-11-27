#!/usr/bin/env bash
# الاستخدام: ./add-music.sh hab-alsaad.mp3 [ثانية البداية في الأغنية]
# يدمج أغنية "هب السعد" مع الفيديو مع تلاشي الصوت في النهاية
set -e
SONG="$1"; START="${2:-0}"
ffmpeg -y -i wedding-announcement-silent.mp4 -ss "$START" -i "$SONG" \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k \
  -af "afade=t=in:st=0:d=1,afade=t=out:st=17.5:d=2.5" -shortest \
  wedding-announcement.mp4
echo "تم: wedding-announcement.mp4"
