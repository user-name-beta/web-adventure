"""Offer Adventure at a custom command prompt.

Copyright 2010-2015 Brandon Rhodes.  Licensed as free software under the
Apache License, Version 2.0 as detailed in the accompanying README.txt.

"""
import argparse
import os
import re
import js
import sys
import asyncio
from . import load_advent_dat
from .game import Game

BAUD = 1200

def baudout(s):
    #out = sys.stdout
    #for c in s:
    #    sleep(9. / BAUD)  # 8 bits + 1 stop bit @ the given baud rate
    #    out.write(c)
    #    out.flush()
    sys.stdout.write(s)

async def loop(savefile):

    if not savefile:
        game = Game()
        load_advent_dat(game, js.window.datafile)
        game.start()
        baudout(game.output)
    else:
        game = Game.resume(savefile)
        baudout('GAME RESTORED\n')

    while not game.is_finished:
        #line = input('> ').lower()
        baudout('> ')

        queue = asyncio.Queue()

        js.window.get_queue = queue.get
        js.window.put_queue = queue.put

        while js.window.input_lines:
            await queue.put(js.window.input_lines.pop(0))

        line = await queue.get()

        baudout(line+'\n')
        line = line.lower()
        words = re.findall(r'\w+', line)
        if words:
            baudout(game.do_command(words))
        await js.window.syncfs(False)

async def main(save):
    try:
        await loop(save)
    except EOFError:
        pass
