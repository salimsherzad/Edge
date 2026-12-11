#!/bin/sh
# 1-second Bitcoin prices (Binance public data files, free, no key) for the days in the test. Usage: sh fetch_binance.sh 2026-11-13 28
cd "$(dirname "$0")" && mkdir -p data/bn && cd data/bn
start=${1:-2026-11-13}; n=${2:-28}; i=0
while [ $i -lt $n ]; do day=$(date -u -d "$start +$i day" +%F); [ -f BTCUSDT-1s-$day.csv ] || { curl -s -m 120 -o $day.zip "https://data.binance.vision/data/spot/daily/klines/BTCUSDT/1s/BTCUSDT-1s-$day.zip" && unzip -o -q $day.zip && rm $day.zip; }; i=$((i+1)); done
