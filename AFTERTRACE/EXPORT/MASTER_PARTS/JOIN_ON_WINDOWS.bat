@echo off
cd /d "%~dp0"
copy /b AFTERTRACE_master.part1+AFTERTRACE_master.part2+AFTERTRACE_master.part3+AFTERTRACE_master.part4+AFTERTRACE_master.part5+AFTERTRACE_master.part6+AFTERTRACE_master.part7 AFTERTRACE_The_Helicopter_Heist_1080p24.mp4
certutil -hashfile AFTERTRACE_The_Helicopter_Heist_1080p24.mp4 SHA256
echo The code above should be:
echo 51ba22f03fbc9f01b3f5a0c85dc6fb0e16a951221afa8a39541284f164d335d6
pause
