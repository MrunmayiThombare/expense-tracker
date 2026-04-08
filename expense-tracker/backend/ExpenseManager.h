#ifndef EXPENSE_MANAGER_H
#define EXPENSE_MANAGER_H

#include "Expense.h"
#include "FileHandler.h"
#include <string>
#include <vector>

class ExpenseManager
{
    std::string filePath;

public:
    ExpenseManager(const std::string &path) : filePath(path) {}

    void add(const Expense &e)
    {
        FileHandler::append(filePath, e.toCSV());
    }

    void remove(const std::string &key)
    {
        auto lines = FileHandler::readAll(filePath);
        std::vector<std::string> updated;

        for (const auto &line : lines)
        {
            if (line.find(key) == std::string::npos)
            {
                updated.push_back(line);
            }
        }

        FileHandler::overwrite(filePath, updated);
    }
};

#endif
