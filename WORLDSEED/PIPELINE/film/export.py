"""Final export: picture + mix -> EXPORT/*.mp4 (H.264 High, two-pass, AAC 48 kHz, faststart).
   python export.py [video kbit/s]      5400 keeps the file near 375 MB; 9000 or more if size does not matter"""
import subprocess, edit, os, sys
R = edit.ROOT; OUT = R+'EXPORT/WORLDSEED_We_Let_a_Desert_Planet_Evolve_for_5_Billion_Years_1080p.mp4'
if __name__ == '__main__':
    K = int(sys.argv[1]) if len(sys.argv) > 1 else 5400; log = R+'RENDERS/x264_2pass'
    V = ['-c:v', 'libx264', '-preset', 'slow', '-b:v', f'{K}k', '-maxrate', f'{K*5//2}k', '-bufsize', f'{K*5}k', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-passlogfile', log]
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', R+'RENDERS/picture.mp4', *V, '-pass', '1', '-an', '-f', 'null', '-'])
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', R+'RENDERS/picture.mp4', '-i', R+'AUDIO/mix/final_mix.wav', '-map', '0:v', '-map', '1:a', *V, '-pass', '2', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
        '-metadata', 'title=We Let a Desert Planet Evolve for 5 Billion Years', '-metadata', 'artist=WORLDSEED', '-movflags', '+faststart', '-shortest', OUT+'.part.mp4']); os.replace(OUT+'.part.mp4', OUT); print('%.0f MB' % (os.path.getsize(OUT)/1e6), OUT)
