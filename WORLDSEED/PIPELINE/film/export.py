"""Final export: picture + mix -> EXPORT/*.mp4 (H.264 High, AAC 48 kHz, faststart)"""
import subprocess, edit, os
R = edit.ROOT; OUT = R+'EXPORT/WORLDSEED_We_Let_a_Desert_Planet_Evolve_for_5_Billion_Years_1080p.mp4'
if __name__ == '__main__':
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', R+'RENDERS/picture.mp4', '-i', R+'AUDIO/mix/final_mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'slow', '-b:v', '6650k', '-maxrate', '16M', '-bufsize', '32M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '48', '-bf', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
        '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-metadata', 'title=We Let a Desert Planet Evolve for 5 Billion Years', '-metadata', 'artist=WORLDSEED', '-movflags', '+faststart', '-shortest', OUT+'.part.mp4']); os.replace(OUT+'.part.mp4', OUT); print('%.0f MB' % (os.path.getsize(OUT)/1e6), OUT)
