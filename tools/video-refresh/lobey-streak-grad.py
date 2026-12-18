import asyncio
from lobey import render
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await render(b,'streak',215,227,160,'lobey_streak')
        await render(b,'grad',215,227,160,'lobey_grad')
        await b.close()
asyncio.run(main())
