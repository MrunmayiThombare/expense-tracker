#ifndef EXPENSE_H
#define EXPENSE_H

#include "ExpenseEntity.h"
#include "CustomExceptions.h"
#include <string>

class Expense : public ExpenseEntity
{
    std::string type;
    std::string category;
    double amount;
    std::string date;

public:
    Expense(std::string t, std::string c, double a, std::string d)
        : type(t), category(c), amount(a), date(d)
    {

        if (a <= 0)
            throw NegativeAmountException();
    }

    std::string toCSV() const override
    {
        return type + "," + category + "," +
               std::to_string(amount) + "," + date;
    }

    std::string getKey() const
    {
        return std::to_string(amount) + "," + date;
    }
};

#endif
