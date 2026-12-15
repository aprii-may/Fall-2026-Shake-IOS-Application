const express = require('express');
const cors = require('cors');
const routes = require('./routes');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', routes);

// need 2 add specifications for error handling 
app.use((error, req, res, next) => {
    if (res.headersSent){
        console.error(error);
        return next(error);
    }
    // Errors made with fail(message, status) carry a 4xx status and a message
    // that is safe to show. Anything else is a 500 with a generic message.
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status >= 500) console.error(error); // 4xx are expected (bad input), only log real failures
    return res.status(status).json({
        error: status < 500 ? error.message : "Something went wrong. Please try again!",
    })
});

module.exports = app;
