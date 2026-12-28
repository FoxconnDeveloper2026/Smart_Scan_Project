window.smartScan = {

    downloadPNG: async function (svg, fileName) {

        const blob = new Blob([svg], {
            type: "image/svg+xml;charset=utf-8"
        });

        const url = URL.createObjectURL(blob);

        const image = new Image();

        image.onload = function () {

            const canvas = document.createElement("canvas");

            canvas.width = image.width;
            canvas.height = image.height;

            const ctx = canvas.getContext("2d");

            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.drawImage(image, 0, 0);

            const link = document.createElement("a");

            link.download = fileName;
            link.href = canvas.toDataURL("image/png");

            link.click();

            URL.revokeObjectURL(url);
        };

        image.onerror = function () {
            URL.revokeObjectURL(url);
            alert("Unable to download the image.");
        };

        image.src = url;
    },

    printCode: function (svg) {

        const printWindow = window.open("", "_blank");

        if (!printWindow) {
            alert("Please allow pop-ups to print.");
            return;
        }

        printWindow.document.write(`
            <html>
            <head>
                <title>SmartScan Print</title>

                <style>
                    body {
                        text-align: center;
                        padding: 30px;
                    }

                    svg {
                        max-width: 100%;
                        height: auto;
                    }
                </style>
            </head>

            <body>
                ${svg}
            </body>
            </html>
        `);

        printWindow.document.close();

        printWindow.onload = function () {
            printWindow.print();
        };
    }
};



window.smartScan.downloadAll = async function (svgs, fileName) {

    if (!svgs || svgs.length === 0)
        return;

    const images = [];

    for (const svg of svgs) {

        const blob = new Blob([svg], {
            type: "image/svg+xml;charset=utf-8"
        });

        const url = URL.createObjectURL(blob);

        const image = new Image();

        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = reject;
            image.src = url;
        });

        URL.revokeObjectURL(url);

        images.push(image);
    }

    const padding = 20;
    const spacing = 25;

    const width = Math.max(...images.map(x => x.width)) + padding * 2;

    const height = images.reduce(
        (total, image) => total + image.height,
        0
    ) + spacing * (images.length - 1) + padding * 2;

    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);

    let y = padding;

    for (const image of images) {

        const x = (width - image.width) / 2;

        ctx.drawImage(image, x, y);

        y += image.height + spacing;
    }

    const link = document.createElement("a");

    link.download = fileName;
    link.href = canvas.toDataURL("image/png");

    link.click();
};


window.smartScan.printAll = function (svgs) {

    console.log("Original print data:", svgs);
    console.log("Original data type:", typeof svgs);
    console.log("Is array:", Array.isArray(svgs));

    // Handle single SVG
    if (typeof svgs === "string") {
        svgs = [svgs];
    }

    if (!Array.isArray(svgs)) {
        console.error("Invalid print data:", svgs);
        alert("Invalid print data.");
        return;
    }

    console.log("Received SVG count:", svgs.length);

    if (svgs.length === 0) {
        alert("No codes available to print.");
        return;
    }

    // Keep every valid SVG string
    const validSvgs = svgs.filter(svg =>
        typeof svg === "string" &&
        svg.trim().includes("<svg")
    );

    console.log("Valid SVG count:", validSvgs.length);

    if (validSvgs.length === 0) {
        alert("No valid QR codes found.");
        return;
    }

    const printWindow = window.open("", "_blank");

    if (!printWindow) {
        alert("Please allow pop-ups to print.");
        return;
    }

    const content = validSvgs.map((svg, index) => {
        return `
    <div class="code">
        ${svg}
    </div>
`;
    }).join("");

    printWindow.document.open();

    printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>SmartScan Print</title>

            <style>
                body {
                    margin: 20px;
                    text-align: center;
                    font-family: Arial, sans-serif;
                }

                .code {
                    margin-bottom: 30px;
                    padding: 15px;
                    page-break-inside: avoid;
                    break-inside: avoid;
                }

                svg {
                    display: block;
                    width: 300px;
                    max-width: 100%;
                    height: auto;
                    margin: auto;
                }

                @media print {
                    .code {
                        page-break-inside: avoid;
                        break-inside: avoid;
                    }
                }
            </style>
        </head>

        <body>
            ${content}
        </body>
        </html>
    `);

    printWindow.document.close();

    printWindow.onload = function () {
        printWindow.focus();
        printWindow.print();
    };
};




window.smartScan.startScanner = async function (elementId, dotnetRef) {

    try {

        // Stop previous scanner if running
        await window.smartScan.stopScanner();

        const scanner = new Html5Qrcode(elementId, {
            formatsToSupport: [
                Html5QrcodeSupportedFormats.QR_CODE,
                Html5QrcodeSupportedFormats.DATA_MATRIX,
                Html5QrcodeSupportedFormats.CODE_128,
                Html5QrcodeSupportedFormats.CODE_39,
                Html5QrcodeSupportedFormats.EAN_13,
                Html5QrcodeSupportedFormats.EAN_8
            ]
        });

        window.smartScan.activeScanner = scanner;

        let scanHandled = false;

        const config = {

            // Faster scanning
            fps: 20,

            // Larger scanning area
            qrbox: function (width, height) {

                const size = Math.floor(
                    Math.min(width, height) * 0.90
                );

                return {
                    width: size,
                    height: size
                };
            },

            aspectRatio: 1.0,

            // Request higher camera resolution
            videoConstraints: {
                facingMode: "environment",
                width: { ideal: 1920 },
                height: { ideal: 1080 }
            }
        };

        await scanner.start(

            { facingMode: "environment" },

            config,

            async (decodedText, decodedResult) => {

                if (scanHandled) return;

                scanHandled = true;

                console.log("SUCCESS SCANNED:", decodedText);

                try {

                    await scanner.stop();
                    await scanner.clear();

                }
                catch (error) {

                    console.log("Scanner cleanup:", error);

                }

                window.smartScan.activeScanner = null;

                await dotnetRef.invokeMethodAsync(
                    "ReceiveScan",
                    decodedText
                );

            },

            (errorMessage) => {

                // Ignore normal scanning errors.

            }
        );

        console.log("High-resolution scanner started");

    }
    catch (error) {

        console.error("Scanner error:", error);

        window.smartScan.activeScanner = null;

        throw error;

    }

};


window.smartScan.stopScanner = async function () {

    const scanner = window.smartScan.activeScanner;

    if (scanner) {
        try {
            await scanner.stop();
        } catch (e) {
            console.warn(e);
        }

        try {
            await scanner.clear();
        } catch (e) {
            console.warn(e);
        }

        window.smartScan.activeScanner = null;
    }
};

window.smartScan.copyText = async function (text) {
    await navigator.clipboard.writeText(text);
};
