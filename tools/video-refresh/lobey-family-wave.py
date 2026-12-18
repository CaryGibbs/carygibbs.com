import asyncio
from lobey import render
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await render(b,'family',290,227,180,'lobey_family')
        await render(b,'wave',215,227,150,'lobey_wave')
        await render(b,'family',241,188,130,'lobey45_family')
        await b.close()
asyncio.run(main())
