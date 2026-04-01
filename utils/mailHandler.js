const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
    host: process.env.MAILTRAP_HOST || "sandbox.smtp.mailtrap.io",
    port: Number(process.env.MAILTRAP_PORT || 465),
    secure: false,
    auth: {
        user: process.env.MAILTRAP_USER || "ae6f85b6959143",
        pass: process.env.MAILTRAP_PASS || "234eb3dd8b722d",
    },
});

async function genericSendMail(options) {
    const info = await transporter.sendMail(options);
    console.log("Message sent:", info.messageId);
    return info;
}

module.exports = {
    sendMail: async (to, url) => {
        return await genericSendMail({
            from: 'admin@haha.com',
            to,
            subject: "RESET PASSWORD REQUEST",
            text: `Click vào đây để đổi mật khẩu: ${url}`,
            html: `Click vào <a href="${url}">đây</a> để đổi mật khẩu`,
        });
    },

    sendNewUserPassword: async (to, password) => {
        return await genericSendMail({
            from: 'admin@haha.com',
            to,
            subject: "Tài khoản đã được tạo",
            text: `Tài khoản của bạn đã được tạo. Username: ${to}. Password: ${password}`,
            html: `<p>Tài khoản của bạn đã được tạo.</p><p><strong>Username</strong>: ${to}</p><p><strong>Password</strong>: ${password}</p><p>Vui lòng đổi mật khẩu ngay sau khi đăng nhập.</p>`,
        });
    }
};