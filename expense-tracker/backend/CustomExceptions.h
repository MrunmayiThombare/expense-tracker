#ifndef CUSTOM_EXCEPTIONS_H
#define CUSTOM_EXCEPTIONS_H

#include <exception>

class NegativeAmountException : public std::exception
{
public:
    const char *what() const noexcept override
    {
        return "Amount cannot be negative or zero";
    }
};

#endif
