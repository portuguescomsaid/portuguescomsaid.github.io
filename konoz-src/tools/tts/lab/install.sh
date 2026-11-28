#!/usr/bin/env bash
# تثبيت محرك صوت مفتوح المصدر على خادم GitHub (CPU). الاستخدام: bash install.sh piper|silma|chatterbox
set -e
python -m pip install -q --upgrade pip
pip install -q num2words
case "$1" in
  piper) pip install -q piper-tts ;;
  silma) pip install -q silma-tts && pip install -q --force-reinstall --no-deps torch torchaudio torchvision --index-url https://download.pytorch.org/whl/cpu ;;
  chatterbox) pip install -q chatterbox-tts ;;
esac
